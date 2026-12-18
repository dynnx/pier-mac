on run argv
	set targetFolder to item 1 of argv
	repeat with i from 2 to (count of argv) by 3
		set wantedId to item i of argv
		set homeId to item (i + 1) of argv
		set fileName to item (i + 2) of argv
		try
			tell application "Music"
				if homeId is "" then
					set wanted to first track of library playlist 1 whose persistent ID is wantedId
				else
					set homeList to first playlist whose persistent ID is homeId
					set wanted to first track of homeList whose persistent ID is wantedId
				end if
				set coverBytes to raw data of artwork 1 of wanted
			end tell
			set handle to open for access POSIX file (targetFolder & "/" & fileName) with write permission
			try
				set eof handle to 0
				write coverBytes to handle
			end try
			close access handle
		end try
	end repeat
	return ""
end run
