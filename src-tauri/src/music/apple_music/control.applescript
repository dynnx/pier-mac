on run argv
	set verb to item 1 of argv
	if application "Music" is not running then return ""
	tell application "Music"
		if verb is "pause" then
			pause
		else if verb is "resume" then
			play
		else if verb is "seek" then
			set player position to ((item 2 of argv) as integer) / 1000
		else if verb is "volume" then
			set sound volume to (item 2 of argv) as integer
		else if verb is "stop" then
			if player state is playing then pause
			set sound volume to (item 2 of argv) as integer
		end if
	end tell
	return ""
end run
