# Gemini Neon: Cursira Playground broadcast redesign (2026-12-13)

Source: PitWall AI Critique thread, Gemini 4 Neon. Full reply in chat handoff.
Key design: 100vh no-scroll grid, rows 44px/1fr/56px, cols 276px/1fr/396px.
Top strip: circuit, lap, flag chip, weather, speed. Left: 22-row timing tower,
INT/GAP toggle, tyre rings, user/Cursira highlights. Center: track map,
rejoin ghost marker, conditional banners (race control, fastest lap, battle
tracker, pit timer), pit window bar. Right top 40%: Race Engineer, 4-cell
status strip (gaps, tyre/cliff, fuel/ERS, flags), radio feed max 4 lines,
cooldown 2 laps + 6s, critical bypass. Right bottom 60%: Strategist you vs
Cursira H2H (proj finish, win/podium %, expected points, plans, next stop),
pit window bar, undercut/overcut/SC option row, top-3 ranked alternatives
with QUEUE. Bottom dock 56px: user status, pace switch, BOX + compound,
2-compound legality. Declutter: delete standings strip, collapse 3 strategy
cards into strategist + dock, log into engineer tab, map labels only
user/Cursira/P1/nearby. Update tiers: motion 100ms, telemetry 1s, race state
per lap. Phases: shell+tower+dock, map overlays, engineer radio, strategist
desk, realism polish.
