# APA match schedules (#181)

The Matches page and dashboard Next Match card read the owner-scoped league snapshot. Manual roster sync attempts a separate fixed schedule query for verified own 8-ball teams by default. Set APA_SCHEDULE_SYNC_ENABLED=false only to disable the experimental request. No new migration or background synchronization is required. Schedule failures preserve prior data; the last successful schedule timestamp is displayed on Matches. Match IDs are upserted, and missing records are retained rather than assumed deleted. Dates display in the browser's local time zone.

The query is based on community-reported fields and requires live verification. Null-ID bye entries, scores and match-specific lineup persistence are not yet supported. No claim of official API authorization is made.
