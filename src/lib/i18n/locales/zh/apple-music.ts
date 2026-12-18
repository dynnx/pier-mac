// Apple Music, played through the Music app.
const appleMusic: Record<string, string> = {
  "music.appleMusic.title": "Apple Music 资料库",
  "music.appleMusic.intro":
    "浏览并播放这台 Mac 上“音乐”App 中的播放列表、歌曲和专辑。点按“连接”，并在 macOS 询问时允许 Harbor 控制“音乐”。",
  "music.appleMusic.audio":
    "Apple Music 通过“音乐”App 播放，因此 Harbor 的均衡器、交叉淡入淡出、音箱和下载对它不起作用。",
  "music.appleMusic.refresh": "刷新",
  "music.appleMusic.empty": "资料库中还没有内容。请在“音乐”App 中添加歌曲或播放列表，然后刷新。",
  "music.appleMusic.connecting":
    "正在读取你的音乐资料库。如果 macOS 询问是否允许 Harbor 控制“音乐”，请选择“允许”。",
  "music.appleMusic.missing": "这台 Mac 上找不到“音乐”App。",
  "music.appleMusic.permission":
    "Harbor 未获准控制“音乐”。请打开“系统设置”，进入“隐私与安全性”、“自动化”，开启 Harbor 下的“音乐”，然后重新连接。",
  "music.appleMusic.unreachable": "Harbor 无法连接“音乐”App。请打开“音乐”后重试。",
  "music.appleMusic.timeout": "“音乐”App 响应时间过长。请检查它是否正在显示消息，然后重试。",
  "music.appleMusic.failed": "“音乐”App 无法完成此操作。请重试。",
  "music.appleMusic.gone": "这首歌已不在你的资料库中。请刷新 Apple Music。",
  "music.appleMusic.notConnected": "请先在“连接”中连接 Apple Music。",
  "music.appleMusic.wontStart":
    "“音乐”没有开始播放这首歌。请打开“音乐”，确认你已登录、订阅有效，并且歌曲能在那里播放。",
  "music.appleMusic.outside": "Apple Music 在“音乐”App 内播放，因此无法在这里使用。",
  "music.appleMusic.row.playlists": "Apple Music 播放列表",
  "music.appleMusic.row.recent": "Apple Music 最近添加",
  "music.appleMusic.row.favorites": "Apple Music 喜爱歌曲",
  "music.appleMusic.row.albums": "Apple Music 专辑",
  "music.appleMusic.row.artists": "Apple Music 艺人",
  "music.appleMusic.row.artist-albums": "专辑",
  "music.cast.appleMusic":
    "Apple Music 在“音乐”App 内播放，无法从 Harbor 发送。请使用“音乐”中的 AirPlay。",
};

export default appleMusic;
