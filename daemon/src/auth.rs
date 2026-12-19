use std::net::UdpSocket;

use argon2::{
    Argon2,
    password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString, rand_core::OsRng},
};
use axum::{
    Json,
    extract::{Request, State},
    http::StatusCode,
    middleware::Next,
    response::{IntoResponse, Response},
};
use axum_extra::extract::cookie::{Cookie, CookieJar, SameSite};
use jsonwebtoken::{DecodingKey, EncodingKey, Header, Validation, decode, encode};
use serde::{Deserialize, Serialize};
use time::Duration;

use crate::AppState;

const SESSION_COOKIE: &str = "dockra_session";

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Claims {
    pub sub: String,
    pub exp: usize,
}

#[derive(Debug, Clone)]
pub struct AuthUser {
    pub username: String,
}

#[derive(Serialize)]
pub struct AuthStatusResponse {
    pub initialized: bool,
    pub authenticated: bool,
    pub username: Option<String>,
    pub hostname: String,
    pub ip: String,
}

#[derive(Deserialize)]
pub struct RegisterRequest {
    pub username: String,
    pub password: String,
    pub confirm_password: String,
}

#[derive(Deserialize)]
pub struct LoginRequest {
    pub username: String,
    pub password: String,
}

#[derive(Deserialize)]
pub struct UpdateAccountRequest {
    pub username: Option<String>,
    pub current_password: Option<String>,
    pub new_password: Option<String>,
}

#[derive(Serialize)]
pub struct AuthUserResponse {
    pub username: String,
}

#[derive(Serialize)]
struct ErrorBody {
    error: String,
}

fn err_resp(status: StatusCode, msg: impl Into<String>) -> Response {
    (status, Json(ErrorBody { error: msg.into() })).into_response()
}

pub fn get_host_identity() -> (String, String) {
    let hostname = std::fs::read_to_string("/etc/hostname")
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "dockra-host".to_string());

    let ip = UdpSocket::bind("0.0.0.0:0")
        .and_then(|sock| {
            sock.connect("8.8.8.8:80")?;
            sock.local_addr()
        })
        .map(|addr| addr.ip().to_string())
        .unwrap_or_else(|_| "127.0.0.1".to_string());

    (hostname, ip)
}

fn hash_password(password: &str) -> Result<String, String> {
    let salt = SaltString::generate(&mut OsRng);
    Argon2::default()
        .hash_password(password.as_bytes(), &salt)
        .map(|h| h.to_string())
        .map_err(|e| format!("password hash failed: {e}"))
}

fn verify_password(password: &str, hash: &str) -> bool {
    let Ok(parsed) = PasswordHash::new(hash) else {
        return false;
    };
    Argon2::default()
        .verify_password(password.as_bytes(), &parsed)
        .is_ok()
}

fn issue_token(username: &str, secret: &str) -> Result<String, String> {
    let exp = (time::OffsetDateTime::now_utc() + Duration::days(7)).unix_timestamp() as usize;
    let claims = Claims {
        sub: username.to_string(),
        exp,
    };
    encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(secret.as_bytes()),
    )
    .map_err(|e| format!("token encode failed: {e}"))
}

fn verify_token(token: &str, secret: &str) -> Option<Claims> {
    decode::<Claims>(
        token,
        &DecodingKey::from_secret(secret.as_bytes()),
        &Validation::default(),
    )
    .ok()
    .map(|data| data.claims)
}

fn build_session_cookie(token: String) -> Cookie<'static> {
    Cookie::build((SESSION_COOKIE, token))
        .path("/")
        .http_only(true)
        .same_site(SameSite::Lax)
        .max_age(Duration::days(7))
        .build()
}

pub async fn status_handler(State(state): State<AppState>, jar: CookieJar) -> impl IntoResponse {
    let (hostname, ip) = get_host_identity();
    let admin = state.db.get_admin_user().unwrap_or(None);
    let initialized = admin.is_some();

    let mut authenticated = false;
    let mut username = None;

    if let Some((admin_name, _)) = admin
        && let Some(cookie) = jar.get(SESSION_COOKIE)
        && let Some(claims) = verify_token(cookie.value(), &state.jwt_secret)
        && claims.sub == admin_name
    {
        authenticated = true;
        username = Some(admin_name);
    }

    Json(AuthStatusResponse {
        initialized,
        authenticated,
        username,
        hostname,
        ip,
    })
}

pub async fn register_handler(
    State(state): State<AppState>,
    jar: CookieJar,
    Json(body): Json<RegisterRequest>,
) -> Response {
    if let Ok(Some(_)) = state.db.get_admin_user() {
        return err_resp(StatusCode::CONFLICT, "Admin account already exists");
    }

    let username = body.username.trim();
    if username.len() < 3 {
        return err_resp(StatusCode::BAD_REQUEST, "Username must be at least 3 characters");
    }
    if body.password.len() < 6 {
        return err_resp(StatusCode::BAD_REQUEST, "Password must be at least 6 characters");
    }
    if body.password != body.confirm_password {
        return err_resp(StatusCode::BAD_REQUEST, "Passwords do not match");
    }

    let hash = match hash_password(&body.password) {
        Ok(h) => h,
        Err(e) => return err_resp(StatusCode::INTERNAL_SERVER_ERROR, e),
    };

    if let Err(e) = state.db.create_admin_user(username, &hash) {
        return err_resp(StatusCode::INTERNAL_SERVER_ERROR, e);
    }

    let token = match issue_token(username, &state.jwt_secret) {
        Ok(t) => t,
        Err(e) => return err_resp(StatusCode::INTERNAL_SERVER_ERROR, e),
    };

    let jar = jar.add(build_session_cookie(token));
    (
        StatusCode::CREATED,
        jar,
        Json(AuthUserResponse {
            username: username.to_string(),
        }),
    )
        .into_response()
}

pub async fn login_handler(
    State(state): State<AppState>,
    jar: CookieJar,
    Json(body): Json<LoginRequest>,
) -> Response {
    let admin = match state.db.get_admin_user() {
        Ok(Some(a)) => a,
        Ok(None) => return err_resp(StatusCode::BAD_REQUEST, "No admin account configured yet"),
        Err(e) => return err_resp(StatusCode::INTERNAL_SERVER_ERROR, e),
    };

    let (admin_username, admin_hash) = admin;
    if body.username.trim() != admin_username || !verify_password(&body.password, &admin_hash) {
        return err_resp(StatusCode::UNAUTHORIZED, "Invalid username or password");
    }

    let token = match issue_token(&admin_username, &state.jwt_secret) {
        Ok(t) => t,
        Err(e) => return err_resp(StatusCode::INTERNAL_SERVER_ERROR, e),
    };

    let jar = jar.add(build_session_cookie(token));
    (
        StatusCode::OK,
        jar,
        Json(AuthUserResponse {
            username: admin_username,
        }),
    )
        .into_response()
}

pub async fn logout_handler(jar: CookieJar) -> impl IntoResponse {
    let removal = Cookie::build((SESSION_COOKIE, ""))
        .path("/")
        .max_age(Duration::seconds(0))
        .build();
    (StatusCode::OK, jar.add(removal), Json(serde_json::json!({ "ok": true })))
}

pub async fn update_account_handler(
    State(state): State<AppState>,
    jar: CookieJar,
    Json(body): Json<UpdateAccountRequest>,
) -> Response {
    let admin = match state.db.get_admin_user() {
        Ok(Some(a)) => a,
        Ok(None) => return err_resp(StatusCode::BAD_REQUEST, "No admin account configured"),
        Err(e) => return err_resp(StatusCode::INTERNAL_SERVER_ERROR, e),
    };
    let (mut current_username, current_hash) = admin;

    if let Some(new_user) = body.username.as_deref().map(str::trim) {
        if new_user.len() < 3 {
            return err_resp(
                StatusCode::BAD_REQUEST,
                "Username must be at least 3 characters",
            );
        }
        if new_user != current_username {
            if let Err(e) = state.db.update_admin_username(new_user) {
                return err_resp(StatusCode::INTERNAL_SERVER_ERROR, e);
            }
            current_username = new_user.to_string();
        }
    }

    if let Some(new_pw) = body.new_password.as_deref() {
        let cur_pw = body.current_password.as_deref().unwrap_or("");
        if !verify_password(cur_pw, &current_hash) {
            return err_resp(StatusCode::UNAUTHORIZED, "Current password is incorrect");
        }
        if new_pw.len() < 6 {
            return err_resp(
                StatusCode::BAD_REQUEST,
                "New password must be at least 6 characters",
            );
        }
        let new_hash = match hash_password(new_pw) {
            Ok(h) => h,
            Err(e) => return err_resp(StatusCode::INTERNAL_SERVER_ERROR, e),
        };
        if let Err(e) = state.db.update_admin_password(&new_hash) {
            return err_resp(StatusCode::INTERNAL_SERVER_ERROR, e);
        }
    }

    let token = match issue_token(&current_username, &state.jwt_secret) {
        Ok(t) => t,
        Err(e) => return err_resp(StatusCode::INTERNAL_SERVER_ERROR, e),
    };
    let jar = jar.add(build_session_cookie(token));

    (
        StatusCode::OK,
        jar,
        Json(AuthUserResponse {
            username: current_username,
        }),
    )
        .into_response()
}

pub async fn require_auth(
    State(state): State<AppState>,
    jar: CookieJar,
    mut req: Request,
    next: Next,
) -> Response {
    let token = jar
        .get(SESSION_COOKIE)
        .map(|c| c.value().to_string())
        .or_else(|| {
            req.headers()
                .get(axum::http::header::AUTHORIZATION)
                .and_then(|v| v.to_str().ok())
                .and_then(|s| s.strip_prefix("Bearer "))
                .map(str::to_string)
        });

    let Some(token) = token else {
        return err_resp(StatusCode::UNAUTHORIZED, "Authentication required");
    };

    let Some(claims) = verify_token(&token, &state.jwt_secret) else {
        return err_resp(StatusCode::UNAUTHORIZED, "Invalid or expired session");
    };

    req.extensions_mut().insert(AuthUser {
        username: claims.sub,
    });
    next.run(req).await
}
