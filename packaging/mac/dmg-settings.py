# Layout of the Mac download, read by dmgbuild (scripts/mac-dmg.sh).
import os.path

app = defines["app"]  # noqa: F821 (dmgbuild provides it)
name = os.path.basename(app)
files = [app]
symlinks = {"Applications": "/Applications"}
icon = os.path.join(app, "Contents/Resources/icon.icns")
background = defines["background"]  # noqa: F821
format = "ULMO"
window_rect = ((200, 160), (640, 420))
default_view = "icon-view"
show_status_bar = show_tab_view = show_toolbar = show_pathbar = show_sidebar = False
icon_size = 112
text_size = 13
icon_locations = {name: (170, 190), "Applications": (470, 190)}
