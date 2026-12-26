# トキログ

時間と現在地を記録するWebアプリ。Vercelで配信し、Supabaseに保存します。

- npm ci と npm run build で dist を生成します。
- Vercel の Production に SUPABASE_URL、SUPABASE_PUBLISHABLE_KEY、TOKILOG_SECRET を設定します。
- supabase/001_init.sql は本番に適用済みです。再実行は不要です。
- 新規環境では tokilog_private.config の singleton を true とし、gate_hash にサーバー秘密値、root_hash に管理者IDの各SHA-256（UTF-8、小文字16進数）を登録します。
- ID、メンバー専用URL、環境変数の値はコミットしないでください。

## 運用

管理画面 https://tokilog-flame.vercel.app/

「メンバー」から6桁の番号、名前、所属グループを指定して専用URLを発行します。URLは本人だけに共有してください。削除後も記録は残ります。
サブ管理者は担当グループのみ閲覧、発行、削除、Excel出力ができます。
端末の位置情報を許可して利用してください。時刻は測位後のサーバー受付時刻（日本時間）です。
住所と周辺施設の検索には Photon と HeartRails Geo API を使います。施設名は候補です。
