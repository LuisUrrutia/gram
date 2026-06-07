export const INSTAGRAM_GRAPHQL_ENDPOINT =
  "https://www.instagram.com/api/graphql";
export const INSTAGRAM_TIMELINE_GRAPHQL_ENDPOINT =
  "https://www.instagram.com/graphql/query/";
export const INSTAGRAM_HOME_URL = "https://www.instagram.com/";
export const INSTAGRAM_CURRENT_USER_ENDPOINT =
  "https://www.instagram.com/api/v1/accounts/current_user/?edit=true";
export const INSTAGRAM_PROFILE_EDIT_FORM_DATA_ENDPOINT =
  "https://www.instagram.com/api/v1/accounts/edit/web_form_data/";
export const INSTAGRAM_WEB_ACCOUNT_EDIT_ENDPOINT =
  "https://www.instagram.com/api/v1/web/accounts/edit/";
export const INSTAGRAM_BLOCKED_ACCOUNTS_PAGE_URL =
  "https://www.instagram.com/accounts/blocked_accounts/";
export const INSTAGRAM_WBLOKS_FETCH_ENDPOINT =
  "https://www.instagram.com/async/wbloks/fetch/";
export const INSTAGRAM_BLOCKED_ACCOUNTS_APP_ID =
  "com.instagram.portable_settings.privacy.blocked_accounts_v2";
export const INSTAGRAM_BLOCKED_ACCOUNTS_RELOADER_APP_ID =
  "com.instagram.portable_settings.blocked_accounts.blocked_accounts_reloader";
export const INSTAGRAM_BLOCKED_ACCOUNTS_CONFIRM_UNBLOCK_APP_ID =
  "com.instagram.portable_settings.blocked_accounts.confirm_unblock_action_handler";
export const INSTAGRAM_BLOCKED_ACCOUNTS_UNBLOCK_APP_ID =
  "com.instagram.portable_settings.blocked_accounts.unblock_action_handler";
export const INSTAGRAM_USER_INFO_ENDPOINT_BASE =
  "https://www.instagram.com/api/v1/users";
export const INSTAGRAM_FRIENDSHIPS_ENDPOINT_BASE =
  "https://www.instagram.com/api/v1/friendships";
export const INSTAGRAM_MEDIA_ENDPOINT_BASE =
  "https://www.instagram.com/api/v1/media";
export const INSTAGRAM_WEB_FRIENDSHIPS_ENDPOINT_BASE =
  "https://www.instagram.com/web/friendships";
export const FRIENDLY_NAME = "usePolarisCreateInboxTrayItemSubmitMutation";
export const DEFAULT_DOC_ID = "26976935465280433";
export const TIMELINE_FRIENDLY_NAME =
  "PolarisFeedRootPaginationCachedQuery_subscribe";
export const DEFAULT_TIMELINE_DOC_ID = "26835100829515742";
export const TIMELINE_ROOT_FIELD_NAME =
  "xdt_api__v1__feed__timeline__connection";
export const POST_FRIENDLY_NAME = "PolarisPostActionLoadPostQueryQuery";
export const DEFAULT_POST_DOC_ID = "8845758582119845";
export const POST_ROOT_FIELD_NAMES = [
  "xdt_shortcode_media",
  "shortcode_media",
] as const;
export const POST_FALLBACK_FRIENDLY_NAME =
  "PolarisClipsTabDesktopContainerQuery";
export const DEFAULT_POST_FALLBACK_DOC_ID = "36115066068141681";
export const POST_FALLBACK_ROOT_FIELD_NAME =
  "xdt_api__v1__clips__home__connection_v2";
export const DEFAULT_IG_APP_ID = "936619743392459";
export const DEFAULT_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) gram/0.1.0 Safari/537.36";

export const REQUIRED_COOKIE_NAMES = [
  "csrftoken",
  "ds_user_id",
  "sessionid",
] as const;
export const TOKEN_NAMES = ["csrftoken", "lsd", "fb_dtsg", "jazoest"] as const;
