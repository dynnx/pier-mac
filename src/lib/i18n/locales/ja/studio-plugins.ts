// Studio look: Plugins and add-ons.
const studioPlugins: Record<string, string> = {
  "Accounts, keys and choices this plugin asks for.":
    "このプラグインが求めるアカウント、キー、設定。",
  "Add a repository to see the plugins it offers. Nothing installs until you pick one.":
    "リポジトリを追加すると、そのプラグインが表示されます。選ぶまで何もインストールされません。",
  "Add plugin": "プラグインを追加",
  "Add repository": "リポジトリを追加",
  "Add-on link": "アドオンのリンク",
  "Add-on store": "アドオンストア",
  "Add-ons": "アドオン",
  "Add-ons bring catalogs, streams and subtitles. Find some in the add-on store.":
    "アドオンはカタログ、ストリーム、字幕を追加します。アドオンストアで探せます。",
  "All repositories": "すべてのリポジトリ",
  "Badge the resolutions a plugin's listing names, best first, and count the rest. Shown only when the plugin provides it.":
    "プラグインの項目に書かれた解像度を良い順に表示し、残りは数で示します。プラグインが提供する場合のみ表示されます。",
  "Browse plugins": "プラグインを見る",
  Development: "開発",
  "Every row is hidden. Use Arrange to bring one back.":
    "すべての行が非表示です。「並べ替え」で戻せます。",
  "Everything is up to date.": "すべて最新です。",
  "Guest link": "ゲストリンク",
  "Hide log": "ログを隠す",
  "Hosted by you": "ホスト: あなた",
  "Hosted by {name}": "ホスト: {name}",
  "Install a plugin that offers rows of its own and they show up here as poster rails.":
    "独自の行を持つプラグインを入れると、ここにポスターの列として表示されます。",
  "Install a stream plugin to see how it answers and read its log here.":
    "ストリームプラグインを入れると、応答の様子とログをここで確認できます。",
  "Invite to {title}": "{title} に招待",
  "Last ran {when}": "最終実行 {when}",
  "Let Android extensions, which stand up rows of their own, be asked from Home, Discover, Catalogs, search and the Play button too. A plugin with no rows of its own has nowhere else to be found, so it is asked either way.":
    "独自の行を持つ Android 拡張機能に、ホーム、発見、カタログ、検索、再生ボタンからも問い合わせます。独自の行がないプラグインは他に表示される場所がないため、常に問い合わせます。",
  "Let auto-download and the next-episode prefetch ask plugins too. Off keeps plugins out of background work.":
    "自動ダウンロードと次のエピソードの先読みでもプラグインに問い合わせます。オフにするとバックグラウンド処理でプラグインを使いません。",
  Log: "ログ",
  "Manage plugins": "プラグインを管理",
  "Needs attention": "要確認",
  "No add-ons installed": "アドオンがインストールされていません",
  "No add-ons match": "一致するアドオンはありません",
  "No plugin catalogs yet": "プラグインのカタログはまだありません",
  "No plugin has anything for that title.": "そのタイトルに対応するプラグインはありません。",
  "No plugins match": "一致するプラグインはありません",
  "Nothing to test yet": "テストできるものはまだありません",
  "Open in Settings": "設定で開く",
  "Paste a Stremio add-on link. You can review it before it is installed.":
    "Stremio アドオンのリンクを貼り付けてください。インストール前に内容を確認できます。",
  "Paste the link of a repository you trust. Nothing installs until you pick a plugin.":
    "信頼できるリポジトリのリンクを貼り付けてください。プラグインを選ぶまで何もインストールされません。",
  "Pause or resume every plugin at once, without removing anything. The switch below decides where they are asked.":
    "何も削除せずに、すべてのプラグインをまとめて一時停止または再開します。下のスイッチで問い合わせる場所を決めます。",
  "Plugin settings": "プラグインの設定",
  "Plugins are paused.": "プラグインは一時停止中です。",
  "Plugins look for streams on sites Harbor does not know about. Everything here was installed by you, from repositories you chose.":
    "プラグインは Harbor が知らないサイトでストリームを探します。ここにあるものはすべて、あなたが選んだリポジトリから自分でインストールしたものです。",
  "Press again to confirm.": "もう一度押して確定します。",
  "Refresh all": "すべて更新",
  Repository: "リポジトリ",
  Room: "ルーム",
  "Room {code}": "ルーム {code}",
  "Runs every plugin Harbor stood down. One that answers comes back; the others stay paused.":
    "Harbor が停止したプラグインをすべて実行します。応答したものは復帰し、それ以外は停止したままです。",
  "Search add-ons": "アドオンを検索",
  "Search plugins": "プラグインを検索",
  "Search the plugins for a title": "プラグインでタイトルを検索",
  "Show languages on plugin posters": "プラグインのポスターに言語を表示",
  "Show quality on plugin posters": "プラグインのポスターに画質を表示",
  "Skipped: {reason}": "スキップ: {reason}",
  "Some plugins name a listing after everything it carries, so its languages are in the title. Harbor reads them back out and badges the poster. Shown only when the plugin provides it.":
    "一部のプラグインは項目名に中身をすべて書くため、言語がタイトルに含まれます。Harbor はそれを読み取ってポスターに表示します。プラグインが提供する場合のみ表示されます。",
  "Song suggestions": "曲のリクエスト",
  "Suggested by {name}": "{name} さんのおすすめ",
  "Test all": "すべてテスト",
  "Try another search or filter.": "別の検索語やフィルターを試してください。",
  "Turned off": "オフ",
  "Turned on": "オン",
  "Updates available": "アップデートがあります",
  "Use plugins outside the Plugins page": "プラグインページ以外でもプラグインを使う",
  "Watch with friends, in sync. Everyone streams on their own device.":
    "友達と同期して観られます。各自が自分のデバイスで再生します。",
  "Connected services": "連携サービス",
  "Cached streams": "キャッシュ済みストリーム",
  "Watch history and scrobbling": "視聴履歴とスクロブル",
  "Anime and manga lists": "アニメとマンガのリスト",
  "Film lists": "映画リスト",
  "Sync between your devices": "デバイス間の同期",
  "Accounts Harbor links to. Open one to connect or disconnect it.":
    "Harbor が連携するアカウントです。開いて接続または接続解除できます。",
};

export default studioPlugins;
