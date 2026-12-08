extends CanvasLayer

# Main Godot 4 Documentary UI & Game-Loop Controller for Project "47 Days"
# Drives Chapters 1, 2, and 3 with HUD-less sensory overlays, Content Advisory,
# Physical Check drawer, WASD 3D checkpoint stealth, sandstorm surges, and Day 47 Epilogue.

@onready var world: SaharaWorld = get_node("../SaharaWorld") as SaharaWorld
@onready var audio: SoundscapeAudio = get_node("../Soundscape") as SoundscapeAudio

var _fx_heat: ColorRect
var _fx_storm: ColorRect
var _fx_blood: ColorRect
var _eyelid_top: ColorRect
var _eyelid_bottom: ColorRect
var _header_bar: HBoxContainer
var _lbl_location: Label
var _lbl_temp: Label
var _panel_scroll: ScrollContainer
var _stage_box: VBoxContainer
var _drawer_panel: PanelContainer
var _drawer_text: RichTextLabel

# Active set-piece state
var _convoy_elapsed: float = 0.0
var _thorn_active: bool = false
var _thorn_progress: float = -1.0
var _next_thorn_at: float = 6.5
var _thorn_resolved: bool = false
var _breakdown_elapsed: float = 0.0
var _checkpoint_step: String = "explore"
var _checkpoint_spatial: Dictionary = {}
var _checkpoint_elapsed: float = 0.0
var _trek_sweep_active: bool = false
var _trek_sweep_timer: float = 0.0
var _trek_prone: bool = false
var _triage_timer: float = 0.0
var _truck_elapsed: float = 0.0
var _truck_holding_breath: bool = true
var _sea_started: bool = false
var _boat_bailing: bool = false
var _boat_ducking: bool = false
var _boat_spot_timer: float = 0.0
var _boat_spot_active: bool = false


func _ready() -> void:
	_build_ui_shell()
	_set_scene("title")


func _build_ui_shell() -> void:
	# Diegetic HUD-less sensory overlays
	_fx_heat = _make_overlay(Color(0.92, 0.66, 0.34, 0.0))
	_fx_storm = _make_overlay(Color(0.68, 0.44, 0.21, 0.0))
	_fx_blood = _make_overlay(Color(0.60, 0.13, 0.09, 0.0))

	_eyelid_top = ColorRect.new()
	_eyelid_top.color = Color(0.02, 0.02, 0.02, 0.96)
	_eyelid_top.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_eyelid_top.anchor_left = 0.0
	_eyelid_top.anchor_right = 1.0
	_eyelid_top.anchor_top = 0.0
	_eyelid_top.anchor_bottom = 0.0
	add_child(_eyelid_top)

	_eyelid_bottom = ColorRect.new()
	_eyelid_bottom.color = Color(0.02, 0.02, 0.02, 0.96)
	_eyelid_bottom.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_eyelid_bottom.anchor_left = 0.0
	_eyelid_bottom.anchor_right = 1.0
	_eyelid_bottom.anchor_top = 1.0
	_eyelid_bottom.anchor_bottom = 1.0
	add_child(_eyelid_bottom)

	# Root margin layout
	var root := MarginContainer.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.add_theme_constant_override("margin_left", 28)
	root.add_theme_constant_override("margin_right", 28)
	root.add_theme_constant_override("margin_top", 20)
	root.add_theme_constant_override("margin_bottom", 24)
	add_child(root)

	var vbox := VBoxContainer.new()
	vbox.add_theme_constant_override("separation", 14)
	root.add_child(vbox)

	# Top documentary bar
	_header_bar = HBoxContainer.new()
	_header_bar.add_theme_constant_override("separation", 14)
	vbox.add_child(_header_bar)

	_lbl_location = Label.new()
	_lbl_location.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_header_bar.add_child(_lbl_location)

	_lbl_temp = Label.new()
	_header_bar.add_child(_lbl_temp)

	var btn_check := Button.new()
	btn_check.text = "CHECK BELONGINGS [TAB]"
	btn_check.pressed.connect(_toggle_drawer)
	_header_bar.add_child(btn_check)

	var btn_mute := Button.new()
	btn_mute.text = "AUDIO: ON"
	btn_mute.pressed.connect(func() -> void:
		audio.set_muted(not audio.muted)
		btn_mute.text = "AUDIO: OFF" if audio.muted else "AUDIO: ON"
	)
	_header_bar.add_child(btn_mute)

	# Spacer pushes interactive panel toward lower half while allowing scroll
	var spacer := Control.new()
	spacer.size_flags_vertical = Control.SIZE_EXPAND_FILL
	vbox.add_child(spacer)

	var card := PanelContainer.new()
	var style := StyleBoxFlat.new()
	style.bg_color = Color(0.07, 0.06, 0.05, 0.88)
	style.border_color = Color(0.78, 0.55, 0.29, 0.45)
	style.set_border_width_all(1)
	style.set_content_margin_all(20)
	card.add_theme_stylebox_override("panel", style)
	vbox.add_child(card)

	_panel_scroll = ScrollContainer.new()
	_panel_scroll.custom_minimum_size = Vector2(0, 290)
	card.add_child(_panel_scroll)

	_stage_box = VBoxContainer.new()
	_stage_box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_stage_box.add_theme_constant_override("separation", 10)
	_panel_scroll.add_child(_stage_box)

	# Physical Check Drawer
	_drawer_panel = PanelContainer.new()
	_drawer_panel.visible = false
	_drawer_panel.anchor_left = 0.66
	_drawer_panel.anchor_right = 0.99
	_drawer_panel.anchor_top = 0.08
	_drawer_panel.anchor_bottom = 0.94
	var dstyle := StyleBoxFlat.new()
	dstyle.bg_color = Color(0.10, 0.08, 0.07, 0.96)
	dstyle.border_color = Color(0.84, 0.62, 0.35, 0.6)
	dstyle.set_border_width_all(1)
	dstyle.set_content_margin_all(16)
	_drawer_panel.add_theme_stylebox_override("panel", dstyle)
	add_child(_drawer_panel)

	var dbox := VBoxContainer.new()
	_drawer_panel.add_child(dbox)

	var btn_close := Button.new()
	btn_close.text = "CLOSE PHYSICAL CHECK"
	btn_close.pressed.connect(func() -> void: _drawer_panel.visible = false)
	dbox.add_child(btn_close)

	_drawer_text = RichTextLabel.new()
	_drawer_text.bbcode_enabled = true
	_drawer_text.size_flags_vertical = Control.SIZE_EXPAND_FILL
	dbox.add_child(_drawer_text)


func _make_overlay(col: Color) -> ColorRect:
	var r := ColorRect.new()
	r.color = col
	r.set_anchors_preset(Control.PRESET_FULL_RECT)
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(r)
	return r


func _clear_stage() -> void:
	for child in _stage_box.get_children():
		child.queue_free()


func _add_heading(text: String) -> void:
	var lbl := Label.new()
	lbl.text = text
	lbl.add_theme_font_size_override("font_size", 24)
	lbl.add_theme_color_override("font_color", Color(0.94, 0.91, 0.86))
	_stage_box.add_child(lbl)


func _add_copy(text: String, col: Color = Color(0.76, 0.70, 0.62)) -> void:
	var lbl := Label.new()
	lbl.text = text
	lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	lbl.add_theme_color_override("font_color", col)
	_stage_box.add_child(lbl)


func _add_buttons(defs: Array[Dictionary]) -> void:
	var row := HFlowContainer.new()
	row.add_theme_constant_override("h_separation", 10)
	row.add_theme_constant_override("v_separation", 8)
	for d in defs:
		var b := Button.new()
		b.text = String(d["label"])
		b.disabled = bool(d.get("disabled", false))
		b.pressed.connect(d["cb"])
		row.add_child(b)
	_stage_box.add_child(row)


func _toggle_drawer() -> void:
	if GameState.scene_id == "title":
		return
	_drawer_panel.visible = not _drawer_panel.visible
	if _drawer_panel.visible:
		var totals: Dictionary = ConcealmentSim.get_total_cash(GameState.concealment)
		var p: Dictionary = GameState.physiology
		_drawer_text.text = (
			"[b]PHYSICAL CHECK[/b]\n\n"
			+ "Hydration: %d%%\nStamina: %d%%\n5L Water Keg: %.1f L\nHeadwrap: %s\n\n"
			% [roundi(p["hydration"]), roundi(p["stamina"]), float(p["water_liters"]), "Intact" if p["headwrap_intact"] else "Torn"]
			+ "[b]CASH & LAYERED CONCEALMENT[/b]\n"
			+ "Total: %d CFA | %d LYD\n" % [totals["cfa"], totals["lyd"]]
			+ "Outer Decoy Pocket: %d CFA\n" % GameState.concealment["cash"]["outer_pocket"]["cfa"]
			+ "Tailored Torso Pocket: %d CFA | %d LYD\n" % [GameState.concealment["cash"]["torso_pocket"]["cfa"], GameState.concealment["cash"]["torso_pocket"]["lyd"]]
			+ "12.5kg Garri Sack: %d CFA | %d LYD\n\n" % [GameState.concealment["cash"]["garri_sack"]["cfa"], GameState.concealment["cash"]["garri_sack"]["lyd"]]
			+ "[b]CONNECTION MAN[/b]\n%s (%s) — Responsiveness: %d%%"
			% [GameState.connection_man["name"], GameState.connection_man["home_hub"], GameState.connection_man["responsiveness"]]
		)


func _set_scene(next_id: String) -> void:
	GameState.scene_id = next_id
	GameState.sandstorm_intensity = 0.0
	_drawer_panel.visible = false
	_header_bar.visible = next_id != "title"

	match next_id:
		"agadez_prep":
			GameState.physiology["day"] = 21
			GameState.physiology["ambient_temp_c"] = 39.0
		"convoy_night":
			GameState.physiology["day"] = 22
			GameState.physiology["ambient_temp_c"] = 14.0
			GameState.physiology["wakefulness"] = 84.0
			_convoy_elapsed = 0.0
			_thorn_active = false
			_thorn_progress = -1.0
			_next_thorn_at = 6.5
		"quicksand":
			GameState.physiology["ambient_temp_c"] = 16.0
			GameState.quicksand_progress = 0.0
			GameState.quicksand_pushback_done = false
		"breakdown_midday":
			GameState.physiology["day"] = 23
			GameState.physiology["ambient_temp_c"] = 49.0
			_breakdown_elapsed = 0.0
			GameState.shared_water_at_breakdown = false
		"checkpoint_seguedine":
			GameState.physiology["day"] = 24
			GameState.physiology["ambient_temp_c"] = 18.0
			_checkpoint_step = "explore"
			_checkpoint_spatial = StealthSim.create_initial()
			_checkpoint_elapsed = 0.0
		"al_gatrun_park":
			GameState.physiology["day"] = 32
			GameState.physiology["ambient_temp_c"] = 47.0
			GameState.connection_man = FactionsSim.advance_broker_decay(GameState.connection_man, 1.0)
		"konza_trek":
			GameState.physiology["day"] = 33
			GameState.physiology["ambient_temp_c"] = 15.0
			_trek_sweep_active = false
			_trek_sweep_timer = 0.0
			_trek_prone = false
		"bags_no_triage":
			GameState.physiology["day"] = 34
			GameState.physiology["ambient_temp_c"] = 17.0
			_triage_timer = 0.0
		"sabha_lodge":
			GameState.physiology["day"] = 35
			GameState.physiology["ambient_temp_c"] = 28.0
		"braq_farm":
			GameState.physiology["day"] = 38
			GameState.physiology["ambient_temp_c"] = 43.0
		"tripoli_disguise":
			GameState.physiology["day"] = 43
			GameState.physiology["ambient_temp_c"] = 26.0
			_truck_elapsed = 0.0
			_truck_holding_breath = true
		"mediterranean_launch":
			GameState.physiology["day"] = 47
			GameState.physiology["ambient_temp_c"] = 19.0
			_sea_started = false
			_boat_bailing = false
			_boat_ducking = false
			_boat_spot_timer = 0.0
			_boat_spot_active = false

	_lbl_location.text = "DAY %d · %s" % [int(GameState.physiology["day"]), next_id.to_upper().replace("_", " ")]
	_lbl_temp.text = "%d°C" % roundi(GameState.physiology["ambient_temp_c"])
	_render_ui()


func _render_ui() -> void:
	_clear_stage()
	match GameState.scene_id:
		"title":
			_add_heading("PROJECT \"47 DAYS\" — THE 47-DAY CORRIDOR (GODOT 4)")
			_add_copy("Grounded narrative action-survival adapted from 'Fisayo Soyombo's 47-day undercover investigation for FIJ (May 22 – July 7, 2026). PEGI 16 / ESRB M Documentary Restraint: zero gunplay, sensitive abuses strictly off-screen.")
			_add_copy("Mode: %s | Tinnitus 2650Hz: %s | Sensory Vignette: %s" % [
				GameState.mode.to_upper(),
				"ON" if GameState.tinnitus_enabled else "OFF",
				"REDUCED" if GameState.reduced_vignette else "FULL",
			], Color(0.87, 0.62, 0.33))
			_add_buttons([
				{"label": "MODE: MIGRANT", "cb": func() -> void: GameState.reset_campaign("migrant"); _render_ui()},
				{"label": "MODE: JOURNALIST", "cb": func() -> void: GameState.reset_campaign("journalist"); _render_ui()},
				{"label": "TOGGLE TINNITUS", "cb": func() -> void: GameState.tinnitus_enabled = not GameState.tinnitus_enabled; audio.tinnitus_enabled = GameState.tinnitus_enabled; _render_ui()},
				{"label": "TOGGLE VIGNETTE", "cb": func() -> void: GameState.reduced_vignette = not GameState.reduced_vignette; _render_ui()},
			])
			_add_buttons([
				{"label": "CHAPTER 1 — AGADEZ TO SÉGUÉDINE (DAY 21)", "cb": func() -> void: _set_scene("agadez_prep")},
				{"label": "CHAPTER 2 — AL GATRUN & SABHA TREK (DAY 32)", "cb": func() -> void: _set_scene("al_gatrun_park")},
				{"label": "CHAPTER 3 — BRAQ, TRIPOLI & SEA (DAY 38–47)", "cb": func() -> void: _set_scene("braq_farm")},
			])

		"agadez_prep":
			var c: Dictionary = GameState.concealment
			var risk: int = ConcealmentSim.calculate_target_profile(c)
			_add_heading("Scene 1: Agadez Ghetto — \"Motor Don Come!\"")
			_add_copy("Distribute your cash across Outer Decoy Pocket (%d CFA), Tailored Torso Pocket (%d CFA), and 12.5kg Garri Sack (%d CFA). Target Profile: %d/100." % [
				c["cash"]["outer_pocket"]["cfa"], c["cash"]["torso_pocket"]["cfa"], c["cash"]["garri_sack"]["cfa"], risk
			])
			_add_buttons([
				{"label": "MOVE 5K OUTER → TORSO", "cb": func() -> void: GameState.concealment = ConcealmentSim.transfer_cash(GameState.concealment, "outer_pocket", "torso_pocket", "cfa", 5000); _render_ui()},
				{"label": "MOVE 5K TORSO → OUTER", "cb": func() -> void: GameState.concealment = ConcealmentSim.transfer_cash(GameState.concealment, "torso_pocket", "outer_pocket", "cfa", 5000); _render_ui()},
				{"label": "PAY ALHAJI BUZU 40,000 CFA FOR 'FRONT SEAT'", "disabled": bool(c["paid_fake_front_seat"]), "cb": func() -> void: GameState.concealment = ConcealmentSim.pay_fake_front_seat(GameState.concealment)["next"]; _render_ui()},
				{"label": "CLIMB ONTO THE TUNDRA (SPARE TYRE) →", "cb": func() -> void: _set_scene("convoy_night")},
			])

		"convoy_night":
			_add_heading("Scene 2: 160 km/h Night Convoy — 20 Reasons to Stay Alive")
			var reason: String = PhysiologySim.REASONS_TO_STAY_ALIVE[GameState.reasons_recited % PhysiologySim.REASONS_TO_STAY_ALIVE.size()]
			_add_copy("\"%s\"" % reason, Color(0.95, 0.88, 0.78))
			_add_copy("Progress: %d%% | Wakefulness: %d%% | Sandstorm: %d%% | Hold [S/Down] to duck thorns." % [
				mini(100, roundi(_convoy_elapsed / 30.0 * 100.0)),
				roundi(GameState.physiology["wakefulness"]),
				roundi(GameState.sandstorm_intensity * 100.0),
			])
			_add_buttons([
				{"label": "RECITE REASON TO STAY ALIVE [SPACE]", "cb": _recite_reason},
			])

		"quicksand":
			var sol: int = ResistanceSim.calculate_group_solidarity(GameState.companions)
			_add_heading("Set-Piece: 04:10 AM — \"Aya Aya Come You!\" (Quicksand)")
			_add_copy("Excavation Progress: %d%% | Group Solidarity: %d/100" % [roundi(GameState.quicksand_progress), sol])
			var on_refuse_slap := func() -> void:
				var res: Dictionary = ResistanceSim.resolve("refuse_slap", sol, 58, float(GameState.physiology["stamina"]), false)
				GameState.quicksand_pushback_done = true
				GameState.companions = ResistanceSim.apply_solidarity_delta(GameState.companions, int(res["solidarity_delta"]))
				GameState.add_journal("Sahara Track", String(res["summary"]))
				_render_ui()
			_add_buttons([
				{"label": "EXCAVATE TYRE & PUSH [SPACE]", "cb": _dig_quicksand},
				{"label": "REFUSE TRAFFICKER'S SLAP (NON-LETHAL PUSHBACK)", "disabled": GameState.quicksand_pushback_done, "cb": on_refuse_slap},
			])

		"breakdown_midday":
			_add_heading("Scene 3: Open Sahara Fuel Pump Failure (49°C)")
			_add_copy("No shade for three hours. 5L Water Keg: %.1f L | Hydration: %d%%" % [float(GameState.physiology["water_liters"]), roundi(GameState.physiology["hydration"])])
			var on_share_water := func() -> void:
				GameState.physiology["water_liters"] = maxf(0.0, float(GameState.physiology["water_liters"]) - 1.5)
				GameState.companions = FactionsSim.apply_water_share(GameState.companions)
				GameState.shared_water_at_breakdown = true
				_render_ui()
			_add_buttons([
				{"label": "DRINK 0.5L FROM KEG", "cb": func() -> void: GameState.physiology = PhysiologySim.drink_from_keg(GameState.physiology, 0.5)["next"]; _render_ui()},
				{"label": "SHARE 1.5L WITH SAMUEL & BAMIDELE", "disabled": GameState.shared_water_at_breakdown, "cb": on_share_water},
				{"label": "TRUCK REPAIRED — RESUME TO SÉGUÉDINE →", "cb": func() -> void: _set_scene("checkpoint_seguedine")},
			])

		"checkpoint_seguedine":
			_render_checkpoint_ui()

		"debrief":
			_add_heading("Chapter 1 Field Report — Approaching Madama")
			var totals: Dictionary = ConcealmentSim.get_total_cash(GameState.concealment)
			_add_copy("Remaining Cash: %d CFA / %d LYD | Hydration: %d%% | Phone: %s" % [
				totals["cfa"], totals["lyd"], roundi(GameState.physiology["hydration"]),
				"Confiscated" if GameState.checkpoint["phone_seized"] else "Intact"
			])
			_add_buttons([
				{"label": "CONTINUE TO CHAPTER 2 — AL GATRUN (DAY 32) →", "cb": func() -> void: _set_scene("al_gatrun_park")},
				{"label": "RETURN TO TITLE", "cb": func() -> void: GameState.reset_campaign(GameState.mode); _set_scene("title")},
			])

		"al_gatrun_park":
			var ch2: Dictionary = GameState.chapter2
			_add_heading("Chapter 2 · Scene 1: Al Gatrun Park — Fake \"Taxi\" Trap (47°C)")
			_add_copy("Alhaji Buzu has ghosted (Responsiveness: %d%%). Two men at the restaurant insist on arranging a 'taxi' without showing your Kano verification photo." % GameState.connection_man["responsiveness"])
			if not bool(ch2["tranke_attempted"]):
				_add_buttons([
					{"label": "REFUSE UNVERIFIED 'TAXI' & BLOW UP BUZU'S PHONE VIA WEE-FEE", "cb": func() -> void: ch2["tranke_attempted"] = true; ch2["tranke_evaded"] = true; _render_ui()},
					{"label": "ACCEPT UNVERIFIED 'TAXI' (TRANKE RISK)", "cb": func() -> void: ch2["tranke_attempted"] = true; ch2["tranke_captured"] = true; _set_scene("debrief_ch2")},
				])
			else:
				_add_buttons([{"label": "BOARD SABHA SALOON CAR (9 PASSENGERS) →", "cb": func() -> void: _set_scene("konza_trek")}])

		"konza_trek":
			var ch2: Dictionary = GameState.chapter2
			_add_heading("Chapter 2 · Scene 2: \"Konza!\" — 20 km Desert Night Trek")
			_add_copy("Distance: %.1f / 20.0 km | Headlight Sweep: %s | Aminu Helped: %s" % [
				float(ch2["trek_km"]), "SWEEPING — DROP PRONE!" if _trek_sweep_active else "Clear", "YES" if ch2["aminu_helped"] else "NO"
			])
			var on_trek_push := func() -> void:
				_trek_prone = false
				ch2["trek_km"] = minf(20.0, float(ch2["trek_km"]) + (5.2 if ch2["aminu_helped"] else 3.8))
				if float(ch2["trek_km"]) >= 20.0:
					_set_scene("bags_no_triage")
				else:
					_render_ui()
			var btns: Array[Dictionary] = [
				{"label": "PUSH FORWARD THROUGH QUICKSAND (+4 KM)", "cb": on_trek_push},
				{"label": "DROP PRONE IN DUNES" if not _trek_prone else "PRONE (HIDDEN)", "cb": func() -> void: _trek_prone = not _trek_prone; _trek_sweep_active = false; _render_ui()},
			]
			if not bool(ch2["aminu_helped"]) and float(ch2["trek_km"]) >= 6.0:
				btns.append({"label": "ACCEPT AMINU'S HAND (CARRY GARRI SACK)", "cb": func() -> void: ch2["aminu_helped"] = true; _render_ui()})
			_add_buttons(btns)

		"bags_no_triage":
			var ch2: Dictionary = GameState.chapter2
			_add_heading("Chapter 2 · Scene 3: \"Bags, No!\" — 30-Second Salvage (%ds left)" % int(ch2["triage_seconds"]))
			var btns: Array[Dictionary] = []
			for item in ch2["triage_items"]:
				var on_grab := func() -> void:
					item["grabbed"] = true
					ch2["triage_seconds"] = maxi(0, int(ch2["triage_seconds"]) - int(item["time"]))
					_render_ui()
				btns.append({
					"label": ("SAVED: " if item["grabbed"] else "GRAB (-%ds): " % int(item["time"])) + String(item["label"]),
					"disabled": bool(item["grabbed"]) or int(ch2["triage_seconds"]) <= 0,
					"cb": on_grab,
				})
			btns.append({"label": "DART INTO SABHA CAR →", "cb": func() -> void: _set_scene("sabha_lodge")})
			_add_buttons(btns)

		"sabha_lodge":
			_add_heading("Chapter 2 · Scene 4: Sabha Lodge (Umar's House)")
			_add_copy("Prince & Eric confirm Alhaji Buzu abandoned you. Umar demands 640 + 1,700 LYD (2,340 LYD) to expedite you to Tripoli—and offers to 'mail your phone safely to Tripoli.'")
			_add_buttons([
				{"label": "DOUBLE-SPEND 2,340 LYD & REFUSE PHONE-MAIL SCAM", "cb": func() -> void: GameState.chapter2["double_spent_umar"] = true; GameState.chapter2["refused_phone_scam"] = true; _set_scene("debrief_ch2")},
				{"label": "WAIT FOR BUZU (HIGH-RAID SABHA GHETTO)", "cb": func() -> void: GameState.chapter2["sent_to_ghetto"] = true; _set_scene("debrief_ch2")},
			])

		"debrief_ch2":
			_add_heading("Chapter 2 Field Report — Al Gatrun to Sabha")
			_add_copy("Tranke: %s | Trek: %.1f km | Sabha: %s" % [
				"Captured" if GameState.chapter2["tranke_captured"] else "Evaded",
				float(GameState.chapter2["trek_km"]),
				"Expedited to Tripoli" if GameState.chapter2["double_spent_umar"] else "Sabha Ghetto"
			])
			_add_buttons([
				{"label": "CONTINUE TO CHAPTER 3 — BRAQ & TRIPOLI (DAY 38) →", "cb": func() -> void: _set_scene("braq_farm")},
				{"label": "RETURN TO TITLE", "cb": func() -> void: GameState.reset_campaign(GameState.mode); _set_scene("title")},
			])

		"braq_farm":
			var ch3: Dictionary = GameState.chapter3
			_add_heading("Chapter 3 · Scene 1: Braq Smuggling Farm — Collective Refusal")
			_add_copy("Twenty migrants from Nigeria, Ghana, Niger, and South Sudan stand together inside the hut as the overseer swings a stick demanding unpaid farm labour.")
			if not bool(ch3["braq_attempted"]):
				_add_buttons([
					{"label": "STAND TOGETHER (20 MIGRANTS) — REFUSE UNPAID LABOUR", "cb": func() -> void: ch3["braq_attempted"] = true; ch3["braq_outcome"] = "dignity_victory"; _render_ui()},
					{"label": "COMPLY & WORK FIELDS", "cb": func() -> void: ch3["braq_attempted"] = true; ch3["braq_outcome"] = "deescalated"; _render_ui()},
				])
			else:
				_add_buttons([{"label": "MOVE NORTH TO GHUT SHAAL / TRIPOLI →", "cb": func() -> void: _set_scene("tripoli_disguise")}])

		"tripoli_disguise":
			var ch3: Dictionary = GameState.chapter3
			_add_heading("Chapter 3 · Scene 2: Ghut Shaal & Tripoli Truck Disguise (Day 43)")
			if not bool(ch3["tripoli_exit_paid"]):
				_add_copy("Pay the 1,350 LYD workshop exit fee, don paint-stained factory overalls, and hide beneath water containers and plastic tables.")
				_add_buttons([{"label": "PAY 1,350 LYD & HIDE UNDER FURNITURE", "cb": func() -> void: ch3["tripoli_exit_paid"] = true; _truck_elapsed = 0.0; _truck_holding_breath = true; _render_ui()}])
			elif not bool(ch3["truck_passed"]):
				_add_copy("Tailgate Inspection: %d%% | Movement Noise: %d%%" % [mini(100, roundi(_truck_elapsed / 8.0 * 100.0)), roundi(ch3["truck_noise"])])
				_add_buttons([{"label": "HOLDING BREATH (STILL)" if _truck_holding_breath else "FREEZE & HOLD BREATH", "cb": func() -> void: _truck_holding_breath = not _truck_holding_breath; _render_ui()}])
			else:
				_add_copy("The officer waves the commercial truck through. You have reached Tripoli's coast.")
				_add_buttons([{"label": "REACH THE MEDITERRANEAN COAST (DAY 47) →", "cb": func() -> void: _set_scene("mediterranean_launch")}])

		"mediterranean_launch":
			if not _sea_started:
				_add_heading("Chapter 3 · Scene 3: The Mediterranean Coast (Day 47)")
				_add_copy("An overcrowded dinghy loads 70+ passengers in darkness. Choose your final fork.")
				var btns: Array[Dictionary] = [
					{"label": "BOARD THE MEDITERRANEAN DINGHY ('IT')", "cb": func() -> void: _sea_started = true; _render_ui()},
					{"label": "REFUSE BOAT — STAY IN TRIPOLI LABOUR LOOP", "cb": func() -> void: GameState.chapter3["ending"] = "tripoli_loop"; _set_scene("debrief_ch3")},
				]
				if GameState.mode == "journalist":
					btns.append({"label": "ACTIVATE EMERGENCY WITNESS EXIT (CAIRO → LAGOS)", "cb": func() -> void: GameState.chapter3["ending"] = "witness_exit"; _set_scene("debrief_ch3")})
				_add_buttons(btns)
			else:
				_add_heading("Open-Sea Buoyancy Crisis — Dark Mediterranean Swells")
				_add_copy("Progress: %d%% | Water in Boat: %d%% | Coast Guard Spotlight: %s" % [
					roundi(GameState.chapter3["boat_progress"]),
					roundi(GameState.chapter3["boat_water"]),
					"SWEEPING — DUCK NOW!" if _boat_spot_active else "Dark"
				])
				_add_buttons([
					{"label": "BAILING WATER (ACTIVE)" if _boat_bailing else "BAIL WATER", "cb": func() -> void: _boat_bailing = not _boat_bailing; if _boat_bailing: _boat_ducking = false; _render_ui()},
					{"label": "DUCKED BELOW GUNWALE" if _boat_ducking else "DUCK SPOTLIGHT", "cb": func() -> void: _boat_ducking = not _boat_ducking; if _boat_ducking: _boat_bailing = false; _render_ui()},
				])

		"debrief_ch3":
			_add_heading("Day 47 Documentary Epilogue — Ending: %s" % String(GameState.chapter3["ending"]).to_upper().replace("_", " "))
			_add_copy("Adapted from 'Fisayo Soyombo's 47-day undercover investigation for the Foundation for Investigative Journalism (FIJ, May 22 – July 7, 2026).")
			_add_buttons([{"label": "RETURN TO TITLE", "cb": func() -> void: GameState.reset_campaign(GameState.mode); _set_scene("title")}])


func _render_checkpoint_ui() -> void:
	if _checkpoint_step == "explore":
		_add_heading("Scene 4: Séguédine Checkpoint — 3D Perimeter Stealth (WASD / C / Shift)")
		_add_copy("Position: (%.1f, %.1f) | Exposure: %d%% | Active Zone: %s | Stamina: %d%%" % [
			float(_checkpoint_spatial["player_x"]), float(_checkpoint_spatial["player_z"]),
			roundi(_checkpoint_spatial["detection"]), String(_checkpoint_spatial["active_zone"]).to_upper(),
			roundi(GameState.physiology["stamina"])
		])
		var zone: String = String(_checkpoint_spatial["active_zone"])
		var btns: Array[Dictionary] = [
			{"label": "STEP STRAIGHT TO OFFICER LINE", "cb": func() -> void: _checkpoint_step = "bribe"; _render_ui()},
		]
		if zone == "back_cover" and not bool(_checkpoint_spatial["sack_stashed_at_back"]):
			btns.insert(0, {"label": "STASH GARRI SACK IN BACK COVER", "cb": func() -> void: _checkpoint_spatial["sack_stashed_at_back"] = true; GameState.checkpoint["sack_placement"] = "back"; _render_ui()})
		elif zone == "perimeter_bypass":
			btns.insert(0, {"label": "SLIP PAST EAST DUNES (STEALTH BYPASS)", "cb": func() -> void: GameState.checkpoint["stealth_bypassed"] = true; _set_scene("debrief")})
		_add_buttons(btns)
	else:
		_add_heading("Séguédine Checkpoint: \"Your Money or I Shoot You! 10,000 CFA\"")
		var on_pay_self := func() -> void:
			var res: Dictionary = ConcealmentSim.resolve_checkpoint_search(GameState.concealment, 10000, 10000, "back", true)
			GameState.concealment = res["next"]
			GameState.checkpoint["paid_self"] = true
			GameState.checkpoint["phone_seized"] = res["phone_seized"]
			_set_scene("debrief")
		var on_bail_out := func() -> void:
			var res: Dictionary = ConcealmentSim.resolve_checkpoint_search(GameState.concealment, 10000, 20000, "back", true)
			GameState.concealment = res["next"]
			GameState.checkpoint["paid_self"] = true
			GameState.checkpoint["bailed_out_companions"] = true
			GameState.companions = FactionsSim.apply_checkpoint_bailout(GameState.companions, true)
			_set_scene("debrief")
		_add_buttons([
			{"label": "RAISE HANDS & PAY 10,000 CFA (BACK SACK SAFE)", "cb": on_pay_self},
			{"label": "BAIL OUT SAMUEL & BAMIDELE (+10,000 CFA) & CONTINUE", "cb": on_bail_out},
		])


func _recite_reason() -> void:
	GameState.physiology = PhysiologySim.recite_reason(GameState.physiology)
	GameState.reasons_recited += 1
	_render_ui()


func _dig_quicksand() -> void:
	GameState.quicksand_progress = minf(100.0, GameState.quicksand_progress + 12.0)
	if GameState.quicksand_progress >= 100.0:
		_set_scene("breakdown_midday")
	else:
		_render_ui()


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("field_check"):
		_toggle_drawer()
	elif event.is_action_pressed("recite_reason"):
		if GameState.scene_id == "convoy_night":
			_recite_reason()
		elif GameState.scene_id == "quicksand":
			_dig_quicksand()


func _process(delta: float) -> void:
	var dt: float = minf(0.1, delta)
	var ducking: bool = Input.is_action_pressed("move_back") or _trek_prone or _boat_ducking
	var searchlight_x: float = 0.0
	var player_pos := Vector2.ZERO
	var crouching: bool = false

	if GameState.scene_id == "convoy_night":
		_convoy_elapsed += dt
		GameState.sandstorm_intensity = PhysiologySim.compute_sandstorm_intensity("convoy_night", _convoy_elapsed)
		GameState.physiology = PhysiologySim.tick(GameState.physiology, dt, false, 0.15, true, GameState.sandstorm_intensity)
		if not _thorn_active and _convoy_elapsed >= _next_thorn_at:
			_thorn_active = true
			_thorn_progress = 0.0
			_thorn_resolved = false
		if _thorn_active:
			_thorn_progress += dt * 0.42
			if _thorn_progress >= 0.86 and not _thorn_resolved:
				_thorn_resolved = true
				if ducking:
					GameState.thorns_dodged += 1
				else:
					GameState.thorns_hit += 1
					GameState.physiology = PhysiologySim.apply_thorn_strike(GameState.physiology)
			if _thorn_progress >= 1.05:
				_thorn_active = false
				_thorn_progress = -1.0
				_next_thorn_at = _convoy_elapsed + 11.0
		if float(GameState.physiology["wakefulness"]) <= 0.0:
			GameState.fallen_from_truck = true
			_set_scene("debrief")
		elif _convoy_elapsed >= 30.0:
			_set_scene("quicksand")

	elif GameState.scene_id == "breakdown_midday":
		_breakdown_elapsed += dt
		GameState.sandstorm_intensity = PhysiologySim.compute_sandstorm_intensity("breakdown_midday", _breakdown_elapsed)
		GameState.physiology = PhysiologySim.tick(GameState.physiology, dt, false, 0.05, false, GameState.sandstorm_intensity)
		if float(GameState.physiology["hydration"]) <= 0.0:
			GameState.collapsed_from_dehydration = true
			_set_scene("debrief")

	elif GameState.scene_id == "checkpoint_seguedine" and _checkpoint_step == "explore":
		_checkpoint_elapsed += dt
		var mx: float = Input.get_axis("move_left", "move_right")
		var mz: float = Input.get_axis("move_forward", "move_back")
		crouching = Input.is_action_pressed("crouch")
		var sprinting: bool = Input.is_action_pressed("sprint")
		var stepped: Dictionary = StealthSim.step(_checkpoint_spatial, mx, mz, crouching, sprinting, dt, _checkpoint_elapsed, float(GameState.physiology["stamina"]))
		_checkpoint_spatial = stepped["next"]
		GameState.physiology = PhysiologySim.tick(GameState.physiology, dt, true, float(stepped["exertion"]), false, 0.0)
		searchlight_x = float(_checkpoint_spatial["searchlight_x"])
		player_pos = Vector2(float(_checkpoint_spatial["player_x"]), float(_checkpoint_spatial["player_z"]))
		if bool(_checkpoint_spatial["caught_by_spotlight"]):
			GameState.checkpoint["spotlight_spotted"] = true
			_checkpoint_step = "bribe"
			_render_ui()

	elif GameState.scene_id == "konza_trek":
		_trek_sweep_timer += dt
		if not _trek_sweep_active and _trek_sweep_timer >= 6.5:
			_trek_sweep_active = true
			_trek_sweep_timer = 0.0
			_render_ui()
		elif _trek_sweep_active and _trek_sweep_timer >= 3.2:
			_trek_sweep_active = false
			_trek_sweep_timer = 0.0
			_render_ui()

	elif GameState.scene_id == "bags_no_triage":
		_triage_timer += dt
		if _triage_timer >= 1.0 and int(GameState.chapter2["triage_seconds"]) > 0:
			_triage_timer = 0.0
			GameState.chapter2["triage_seconds"] = maxi(0, int(GameState.chapter2["triage_seconds"]) - 1)
			_render_ui()

	elif GameState.scene_id == "tripoli_disguise" and bool(GameState.chapter3["tripoli_exit_paid"]) and not bool(GameState.chapter3["truck_passed"]):
		_truck_elapsed += dt
		var noise: float = float(GameState.chapter3["truck_noise"]) + (-14.0 if _truck_holding_breath else 24.0) * dt
		GameState.chapter3["truck_noise"] = clampf(noise, 0.0, 100.0)
		if float(GameState.chapter3["truck_noise"]) >= 100.0:
			GameState.chapter3["ending"] = "tripoli_loop"
			_set_scene("debrief_ch3")
		elif _truck_elapsed >= 8.0:
			GameState.chapter3["truck_passed"] = true
			_render_ui()

	elif GameState.scene_id == "mediterranean_launch" and _sea_started:
		_boat_spot_timer += dt
		if not _boat_spot_active and _boat_spot_timer >= 5.5:
			_boat_spot_active = true
			_boat_spot_timer = 0.0
			_render_ui()
		elif _boat_spot_active and _boat_spot_timer >= 3.0:
			_boat_spot_active = false
			_boat_spot_timer = 0.0
			_render_ui()
		var water: float = float(GameState.chapter3["boat_water"]) + (5.4 - (14.5 if _boat_bailing else 0.0)) * dt
		GameState.chapter3["boat_water"] = clampf(water, 0.0, 100.0)
		GameState.chapter3["boat_progress"] = clampf(float(GameState.chapter3["boat_progress"]) + (3.2 if _boat_bailing else 5.2) * dt, 0.0, 100.0)
		searchlight_x = sin(_boat_spot_timer * 2.1) * 6.0
		if float(GameState.chapter3["boat_water"]) >= 100.0:
			GameState.chapter3["ending"] = "sea_tragedy"
			_set_scene("debrief_ch3")
		elif _boat_spot_active and _boat_bailing and not _boat_ducking:
			GameState.chapter3["ending"] = "coast_guard_detention"
			_set_scene("debrief_ch3")
		elif float(GameState.chapter3["boat_progress"]) >= 100.0:
			GameState.chapter3["ending"] = "mediterranean_survivor"
			_set_scene("debrief_ch3")

	# Update HUD-less diegetic overlays
	var fx_scale: float = 0.45 if GameState.reduced_vignette else 1.0
	_fx_heat.color.a = maxf(0.0, (float(GameState.physiology["thermal_stress"]) - 20.0) / 80.0) * 0.35 * fx_scale
	_fx_storm.color.a = GameState.sandstorm_intensity * 0.55 * fx_scale
	_fx_blood.color.a = (float(GameState.physiology["injury"]) / 100.0) * 0.45 * fx_scale
	if GameState.scene_id == "convoy_night":
		var droop: float = maxf(0.0, (70.0 - float(GameState.physiology["wakefulness"])) / 70.0) * (0.24 if GameState.reduced_vignette else 0.45)
		_eyelid_top.anchor_bottom = droop
		_eyelid_bottom.anchor_top = 1.0 - droop
	else:
		_eyelid_top.anchor_bottom = 0.0
		_eyelid_bottom.anchor_top = 1.0

	# Update Audio & 3D World
	var speed_factor: float = 1.0 if GameState.scene_id == "convoy_night" else (0.2 if GameState.scene_id == "tripoli_disguise" else 0.0)
	audio.wind_level = 0.9 if GameState.scene_id in ["convoy_night", "konza_trek", "mediterranean_launch"] else 0.3
	audio.engine_speed = speed_factor
	audio.sandstorm_intensity = GameState.sandstorm_intensity
	audio.stress_level = maxf(float(GameState.physiology["thermal_stress"]) / 100.0, (100.0 - float(GameState.physiology["wakefulness"])) / 100.0)

	world.update_visuals(
		dt,
		GameState.scene_id,
		speed_factor,
		ducking,
		GameState.sandstorm_intensity,
		_thorn_progress if _thorn_active else -1.0,
		player_pos,
		crouching,
		searchlight_x
	)
