"""How the window of the downloaded file looks (dmgbuild reads this): the app on the left, Applications on the right."""
app = defines["app"]  # noqa: F821  dmgbuild puts it there
here = defines["here"]  # noqa: F821
format = "ULFO"
files = [app]
symlinks = {"Applications": "/Applications"}
background = here + "/dmg.png"
window_rect = ((200, 160), (660, 460))
icon_size = 112
text_size = 13
icon_locations = {"KiteStudio.app": (180, 190), "Applications": (480, 190)}
show_status_bar = show_tab_view = show_toolbar = show_pathbar = show_sidebar = False
default_view = "icon-view"
