# トキログ

時間と現在地を記録するWebアプリ。Vercelで配信し、Supabaseに保存します。

- npm ci と npm run build で dist を生成します。
- Vercel の Production に SUPABASE_URL、SUPABASE_PUBLISHABLE_KEY、TOKILOG_SECRET を設定します。
- supabase/001_init.sql は本番に適用済みです。再実行は不要です。
- 新規環境では tokilog_private.config の singleton を true とし、gate_hash にサーバー秘密値、root_hash に管理者IDの各SHA-256（UTF-8、小文字16進数）を登録します。
- ID、メンバー専用URL、環境変数の値はコミットしないでください。
