on run argv
	set wantedId to item 1 of argv
	set homeId to item 2 of argv
	tell application "Music"
		if homeId is "" then
			set wanted to first track of library playlist 1 whose persistent ID is wantedId
		else
			set homeList to first playlist whose persistent ID is homeId
			set wanted to first track of homeList whose persistent ID is wantedId
		end if
		set volumeBefore to sound volume
		if player state is playing then pause
		set sound volume to (item 3 of argv) as integer
		play wanted with once
	end tell
	return volumeBefore as text
end run
