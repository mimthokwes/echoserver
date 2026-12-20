use axum::{
    extract::{Request, State},
    http::StatusCode,
    middleware::Next,
    response::Response,
};
use axum_extra::extract::cookie::CookieJar;

use crate::AppState;

use super::{
    crypto::{SESSION_COOKIE, verify_token},
    models::{AuthUser, err_resp},
};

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
