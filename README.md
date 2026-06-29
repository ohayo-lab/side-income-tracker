# 副業収入チェック

個人用の副業収入管理アプリです。

## iPhoneで使う流れ

1. このフォルダの中身をGitHubリポジトリにアップロードする
2. GitHub Pagesを有効にする
3. 公開URLをiPhoneのSafariで開く
4. 共有ボタンから「ホーム画面に追加」を選ぶ

## 保存について

Firebaseを設定する前は、入力データはブラウザ内に保存されます。GitHubには入力した案件データは送信されません。

端末を変える場合やバックアップしたい場合は、アプリ内のCSV出力/CSV読込を使ってください。

Firebaseを設定すると、PCとiPhoneで同じGoogleアカウントにログインして記録を共有できます。

## GitHub Pages設定

GitHubのリポジトリ画面で以下を設定します。

- Settings
- Pages
- Source: Deploy from a branch
- Branch: main
- Folder: /root

設定後、表示されたURLをSafariで開いてください。

## Firebase同期設定

1. Firebase Consoleで新しいプロジェクトを作る
2. Webアプリを追加する
3. 表示されたfirebaseConfigを`firebase-config.js`に貼る
4. AuthenticationでGoogleログインを有効にする
5. Firestore Databaseを作成する
6. Firestore Rulesに`firestore.rules`の内容を貼る
7. GitHubへ`firebase-config.js`、`app.js`、`index.html`、`styles.css`、`service-worker.js`をアップロードする

Firestoreの保存場所は、ログインユーザーごとに`users/{uid}/entries/{entryId}`です。
