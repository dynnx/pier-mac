// Words from many screens that had no translation yet, caught up on 2026-12-18.
const catchUp: Record<string, string> = {
  "open Harbor": "Harbor öffnen",
  "Harbor is locked": "Harbor ist gesperrt",
  Unlock: "Entsperren",
  "Home couldn't load right now": "Die Startseite konnte gerade nicht geladen werden",
  "Use offline mode": "Offline-Modus verwenden",
  "Sync and account": "Synchronisierung und Konto",
  "Sign in with GitHub": "Mit GitHub anmelden",
  "Synced as {name}": "Synchronisiert als {name}",
  "Not synced": "Nicht synchronisiert",
  "{n} new episodes": "{n} neue Folgen",
  "S{s} E{e} comes out {when}": "S{s} E{e} erscheint {when}",
  "Always show": "Immer anzeigen",
  "Single episodes first": "Einzelne Folgen zuerst",
  "Let the safety filter decide": "Den Sicherheitsfilter entscheiden lassen",
  "Filmed in a cinema": "Im Kino abgefilmt",
  "Below your lowest quality": "Unter deiner niedrigsten Qualität",
  "Above your highest quality": "Über deiner höchsten Qualität",
  "Larger than your limit": "Größer als dein Limit",
  "A whole season, not this episode": "Eine ganze Staffel, nicht diese Folge",
  "Nothing to play in it": "Enthält nichts Abspielbares",
  "A message from the addon, not a video": "Eine Nachricht des Add-ons, kein Video",
  "Not a video file": "Keine Videodatei",
  "Trailer or extra": "Trailer oder Bonusmaterial",
  "From a group known for fakes": "Von einer Gruppe, die für Fälschungen bekannt ist",
  "Could be a harmful file": "Könnte eine schädliche Datei sein",
  "Too small to be the real video": "Zu klein für das echte Video",
  "Claims a quality that is not out yet": "Gibt eine Qualität an, die es noch nicht gibt",
  "A different title": "Ein anderer Titel",
  "A different year": "Ein anderes Jahr",
  "A different season": "Eine andere Staffel",
  "A different episode": "Eine andere Folge",
  "Not in your languages": "Nicht in deinen Sprachen",
  "Looks like a fake": "Sieht nach einer Fälschung aus",
  "Did not pass the checks": "Hat die Prüfungen nicht bestanden",
  "No name": "Kein Name",
  "GitHub wants you to sign in again.": "GitHub möchte, dass du dich erneut anmeldest.",
  "The sync file on GitHub can't be read, so it is left alone.":
    "Die Synchronisierungsdatei auf GitHub ist nicht lesbar und bleibt daher unverändert.",
  "GitHub asks for a break. Harbor tries again by itself.":
    "GitHub bittet um eine Pause. Harbor versucht es von selbst erneut.",
  "The last sync didn't work. Harbor tries again by itself.":
    "Die letzte Synchronisierung hat nicht geklappt. Harbor versucht es von selbst erneut.",
  "Only profiles are synced while Nuvio is your account provider.":
    "Solange Nuvio dein Kontoanbieter ist, werden nur Profile synchronisiert.",
  "Not synced yet.": "Noch nicht synchronisiert.",
  "Open last channels": "Letzte Sender öffnen",
  "Best quality": "Beste Qualität",
  "When Harbor opens": "Wenn Harbor startet",
  "Open Harbor on": "Harbor öffnen mit",
  "The page you see first.": "Die Seite, die du zuerst siehst.",
  "Lock Harbor": "Harbor sperren",
  "Asks for Touch ID, your password or your profile's PIN when Harbor opens.":
    "Fragt beim Öffnen von Harbor nach Touch ID, deinem Passwort oder der PIN deines Profils.",
  "Asks for your profile's PIN when Harbor opens.":
    "Fragt beim Öffnen von Harbor nach der PIN deines Profils.",
  "Give your profile a PIN first.": "Lege zuerst eine PIN für dein Profil fest.",
  "Live TV watch history": "Live-TV-Verlauf",
  "The channels under Recent and Most watched. Favorites and pins stay.":
    "Die Sender unter „Zuletzt“ und „Meistgesehen“. Favoriten und angeheftete Sender bleiben.",
  "Your own app ID": "Deine eigene App-ID",
  "App ID": "App-ID",
  "Optional. Use an app you made at anilist.co/settings/developer, with https://anilist.co/api/v2/oauth/pin as its redirect. It is used the next time you connect; leave it empty for Harbor's.":
    "Optional. Verwende eine App, die du unter anilist.co/settings/developer erstellt hast, mit https://anilist.co/api/v2/oauth/pin als Weiterleitung. Sie gilt ab der nächsten Verbindung. Leer lassen, um die von Harbor zu verwenden.",
  "Optional. Use an app you made at myanimelist.net/apiconfig, of type Other. After signing in, paste the address of the page you land on. It is used the next time you connect; leave it empty for Harbor's.":
    "Optional. Verwende eine App vom Typ „Other“, die du unter myanimelist.net/apiconfig erstellt hast. Füge nach dem Anmelden die Adresse der Seite ein, auf der du landest. Sie gilt ab der nächsten Verbindung. Leer lassen, um die von Harbor zu verwenden.",
  "Quality and size": "Qualität und Größe",
  "Simple limits for every list of sources. If a quality, size or season limit would leave nothing, Harbor shows what there is. The picker always says what was hidden and why.":
    "Einfache Grenzen für jede Quellenliste. Wenn eine Grenze für Qualität, Größe oder Staffel nichts übrig lassen würde, zeigt Harbor, was da ist. Die Auswahl sagt immer, was ausgeblendet wurde und warum.",
  "Lowest quality": "Niedrigste Qualität",
  "Highest quality": "Höchste Qualität",
  "Largest file": "Größte Datei",
  "Whole seasons are not counted, because their size says little about one episode.":
    "Ganze Staffeln zählen nicht, weil ihre Größe wenig über eine einzelne Folge aussagt.",
  "Whole seasons in one file": "Ganze Staffeln in einer Datei",
  "Some sources hold a full season. Harbor plays the right episode out of them.":
    "Manche Quellen enthalten eine ganze Staffel. Harbor spielt daraus die richtige Folge ab.",
  "Hide cinema recordings": "Kinomitschnitte ausblenden",
  "Leaves out films recorded with a camera in a cinema, even when there is nothing else.":
    "Lässt Filme weg, die im Kino mit einer Kamera aufgenommen wurden, auch wenn es nichts anderes gibt.",
  "Prefer HDR": "HDR bevorzugen",
  "Puts HDR and Dolby Vision ahead of other sources of the same quality. Turn it off if your screen does not show HDR.":
    "Stellt HDR und Dolby Vision vor andere Quellen gleicher Qualität. Schalte es aus, wenn dein Bildschirm kein HDR zeigt.",
  "Tell me about new episodes": "Über neue Folgen informieren",
  "For the shows in Continue Watching, while Harbor is open. A show with its own reminder keeps using that one. Off by default.":
    "Für die Serien unter „Weiterschauen“, solange Harbor geöffnet ist. Eine Serie mit eigener Erinnerung behält diese. Standardmäßig aus.",
  "When it's out": "Wenn sie erscheint",
  "15 min before": "15 Min. vorher",
  "{voice} isn't answering right now. Try again, or pick another voice.":
    "{voice} antwortet gerade nicht. Versuch es noch einmal oder wähle eine andere Stimme.",
  "There is nothing to read aloud on this page.": "Auf dieser Seite gibt es nichts vorzulesen.",
  "The voice service is slow right now. Still trying…":
    "Der Sprachdienst ist gerade langsam. Harbor versucht es weiter …",
  "{voice} isn't answering right now, so your device's own voice is reading.":
    "{voice} antwortet gerade nicht, deshalb liest die Stimme deines Geräts vor.",
  "None of your sources has a book that matches.": "Keine deiner Quellen hat ein passendes Buch.",
  "Some sources did not answer.": "Einige Quellen haben nicht geantwortet.",
  "nothing matching ({count} unrelated results hidden)":
    "nichts Passendes ({count} unpassende Ergebnisse ausgeblendet)",
  "nothing found": "nichts gefunden",
  "Open Library, Project Gutenberg, Unglue.it and the Internet Archive only carry free, mostly older books. Z-Library has most newer books.":
    "Open Library, Project Gutenberg, Unglue.it und das Internet Archive haben nur kostenlose, meist ältere Bücher. Z-Library hat die meisten neueren Bücher.",
  "Add Z-Library and search again": "Z-Library hinzufügen und erneut suchen",
  "Your library may have this book.": "Vielleicht hat deine Bibliothek dieses Buch.",
  "No free copy found.": "Keine kostenlose Ausgabe gefunden.",
  "Borrow from your library": "In deiner Bibliothek ausleihen",
  "Buy on Apple Books": "Bei Apple Books kaufen",
  "Watch two at once": "Zwei gleichzeitig ansehen",
  "{n} live now": "{n} jetzt live",
  "{n} more today": "{n} weitere heute",
  "Next for you: {away} at {home}, {when}": "Als Nächstes für dich: {away} bei {home}, {when}",
  "Hide scores until I ask": "Spielstände ausblenden, bis ich frage",
  "Scores and winners stay covered until you open a game and show them.":
    "Ergebnisse und Sieger bleiben verdeckt, bis du ein Spiel öffnest und sie anzeigst.",
  "Market odds": "Marktquoten",
  "Hide odds": "Quoten ausblenden",
  "View market": "Markt ansehen",
  "Fetched {time}": "Abgerufen um {time}",
  "Market-implied probabilities. Prices can change; this is not a prediction.":
    "Vom Markt abgeleitete Wahrscheinlichkeiten. Preise können sich ändern; das ist keine Vorhersage.",
  Where: "Ort",
  Crowd: "Zuschauer",
  Weather: "Wetter",
  Officials: "Schiedsrichter",
  "Ones to watch": "Darauf solltest du achten",
  "Top performers": "Beste Leistungen",
  Plays: "Spielzüge",
  "Match facts": "Spielinfos",
  "Key moments": "Wichtige Momente",
  "Every play": "Alle Spielzüge",
  "Show the score": "Spielstand anzeigen",
  "Add to Multiview": "Zur Mehrfachansicht hinzufügen",
  "{name} is ready in Multiview": "{name} ist in der Mehrfachansicht bereit",
  "Open on Polymarket": "Auf Polymarket öffnen",
  "Your profiles, settings, themes, teams and lists stay the same on all your devices.":
    "Deine Profile, Einstellungen, Designs, Teams und Listen bleiben auf allen deinen Geräten gleich.",
  "Turn it off here to give this device a look of its own.":
    "Schalte es hier aus, um diesem Gerät ein eigenes Aussehen zu geben.",
  "Everything stays on this device. It just stops following your other ones.":
    "Alles bleibt auf diesem Gerät. Es folgt nur deinen anderen Geräten nicht mehr.",
  "Scan this, or open github.com/login/device, and enter the code.":
    "Scanne das oder öffne github.com/login/device und gib den Code ein.",
  "Address of GitHub's sign-in page": "Adresse der GitHub-Anmeldeseite",
  "Waiting for GitHub": "Warten auf GitHub",
  "Harbor goes on by itself once GitHub has said yes.":
    "Harbor macht von selbst weiter, sobald GitHub zugestimmt hat.",
  "Signing in works in the Harbor app, not on this web page.":
    "Die Anmeldung funktioniert in der Harbor-App, nicht auf dieser Webseite.",
  "Shows a code to enter on your phone.": "Zeigt einen Code, den du auf deinem Handy eingibst.",
  "Getting a code…": "Code wird geholt …",
  "Sign out of GitHub?": "Von GitHub abmelden?",
  "1 source hidden as fake, mismatched or outside your limits":
    "1 Quelle ausgeblendet: gefälscht, unpassend oder außerhalb deiner Grenzen",
  "{n} sources hidden as fake, mismatched or outside your limits":
    "{n} Quellen ausgeblendet: gefälscht, unpassend oder außerhalb deiner Grenzen",
  "Harbor in a browser can't open torrents by itself. Add TorBox or another debrid service in Settings, or pick another source.":
    "Harbor kann im Browser Torrents nicht selbst öffnen. Füge in den Einstellungen TorBox oder einen anderen Debrid-Dienst hinzu oder wähle eine andere Quelle.",
  "Harbor community": "Harbor-Community",
  "Enter this code at github.com/login/device": "Gib diesen Code unter github.com/login/device ein",
  "Copy code and open GitHub": "Code kopieren und GitHub öffnen",
  "Copied. Paste it on GitHub; Harbor goes on by itself.":
    "Kopiert. Füge ihn bei GitHub ein; Harbor macht von selbst weiter.",
  "Sign in once on each device and your profiles, settings, themes, teams and lists stay the same on all of them.":
    "Melde dich einmal auf jedem Gerät an, dann bleiben deine Profile, Einstellungen, Designs, Teams und Listen überall gleich.",
  "Everything is kept in a secret gist of your own GitHub account.":
    "Alles liegt in einem geheimen Gist deines eigenen GitHub-Kontos.",
  "The original Harbor's own sign-in, only for public profiles and shared themes.":
    "Die Anmeldung des ursprünglichen Harbor, nur für öffentliche Profile und geteilte Designs.",
  "Some recordings could not be moved to the Trash.":
    "Einige Aufnahmen konnten nicht in den Papierkorb gelegt werden.",
  "Move {n} to the Trash": "{n} in den Papierkorb legen",
  "Move to the Trash": "In den Papierkorb legen",
  "A relay is optional: Watch Together works without one. Listen together needs one, and uses Harbor's if you have none.":
    "Ein Relay ist optional: „Gemeinsam schauen“ funktioniert ohne. „Zusammen hören“ braucht eines und nutzt das von Harbor, wenn du keines hast.",
};

export default catchUp;
