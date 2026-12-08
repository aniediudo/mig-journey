class_name ConcealmentSim
extends RefCounted

const SLOTS: Array[String] = ["outer_pocket", "torso_pocket", "garri_sack"]


static func create_initial(mode: String) -> Dictionary:
	var items: Array[Dictionary] = [
		{"id": "phone", "label": "Smartphone (Documenting & Contacts)", "slot": "garri_sack", "confiscated": false, "lost": false},
		{"id": "passport", "label": "Nigerian Passport", "slot": "torso_pocket", "confiscated": false, "lost": false},
	]
	if mode == "journalist":
		items.append({"id": "gps_tracker", "label": "Compact Satellite GPS Tracker", "slot": "garri_sack", "confiscated": false, "lost": false})

	return {
		"cash": {
			"outer_pocket": {"cfa": 15000, "lyd": 0},
			"torso_pocket": {"cfa": 35000, "lyd": 60},
			"garri_sack": {"cfa": 20000, "lyd": 64},
		},
		"items": items,
		"has_belt_or_watch": false,
		"paid_fake_front_seat": false,
		"garri_kg": 12.5,
	}


static func get_total_cash(state: Dictionary) -> Dictionary:
	var total_cfa: int = 0
	var total_lyd: int = 0
	for slot in SLOTS:
		total_cfa += int(state["cash"][slot]["cfa"])
		total_lyd += int(state["cash"][slot]["lyd"])
	return {"cfa": total_cfa, "lyd": total_lyd}


static func transfer_cash(state: Dictionary, from_slot: String, to_slot: String, currency: String, amount: int) -> Dictionary:
	if from_slot == to_slot or amount <= 0:
		return state
	var next: Dictionary = state.duplicate(true)
	var available: int = int(next["cash"][from_slot][currency])
	var moved: int = mini(available, amount)
	if moved <= 0:
		return state
	next["cash"][from_slot][currency] = available - moved
	next["cash"][to_slot][currency] = int(next["cash"][to_slot][currency]) + moved
	return next


static func move_item(state: Dictionary, item_id: String, target_slot: String) -> Dictionary:
	var next: Dictionary = state.duplicate(true)
	for item in next["items"]:
		if item["id"] == item_id and not bool(item["confiscated"]) and not bool(item["lost"]):
			item["slot"] = target_slot
	return next


static func pay_fake_front_seat(state: Dictionary) -> Dictionary:
	var fee: int = 40000
	if bool(state["paid_fake_front_seat"]) or int(get_total_cash(state)["cfa"]) < fee:
		return {"next": state, "paid": false}
	var next: Dictionary = state.duplicate(true)
	var remaining: int = fee
	for slot in ["garri_sack", "torso_pocket", "outer_pocket"]:
		var avail: int = int(next["cash"][slot]["cfa"])
		var take: int = mini(avail, remaining)
		next["cash"][slot]["cfa"] = avail - take
		remaining -= take
	next["paid_fake_front_seat"] = true
	return {"next": next, "paid": true}


static func calculate_target_profile(state: Dictionary) -> int:
	var score: int = 15
	if bool(state["has_belt_or_watch"]):
		score += 25
	for item in state["items"]:
		if not bool(item["confiscated"]) and not bool(item["lost"]) and item["slot"] == "outer_pocket":
			score += 25
	if int(state["cash"]["outer_pocket"]["cfa"]) < 5000:
		score += 20
	return mini(100, score)


static func resolve_checkpoint_search(
	state: Dictionary,
	demanded_cfa: int,
	pay_amount_cfa: int,
	sack_placement: String,
	surrender_posture_used: bool
) -> Dictionary:
	var next: Dictionary = state.duplicate(true)
	var remaining: int = pay_amount_cfa
	for slot in SLOTS:
		var avail: int = int(next["cash"][slot]["cfa"])
		var take: int = mini(avail, remaining)
		next["cash"][slot]["cfa"] = avail - take
		remaining -= take

	var actually_paid: int = pay_amount_cfa - remaining
	var underpaid: bool = actually_paid < demanded_cfa
	var escalation: int = 20
	if underpaid:
		escalation += 45
	if not surrender_posture_used:
		escalation += 20
	if sack_placement == "front":
		escalation += 15

	var phone_seized: bool = false
	var tracker_seized: bool = false
	for item in next["items"]:
		if bool(item["confiscated"]) or bool(item["lost"]):
			continue
		var is_electronic: bool = item["id"] == "phone" or item["id"] == "gps_tracker"
		if not is_electronic:
			continue
		var exposed_outer: bool = item["slot"] == "outer_pocket"
		var exposed_garri: bool = item["slot"] == "garri_sack" and (sack_placement == "front" or underpaid)
		var exposed_torso: bool = item["slot"] == "torso_pocket" and escalation >= 85
		if exposed_outer or exposed_garri or exposed_torso:
			item["confiscated"] = true
			if item["id"] == "phone":
				phone_seized = true
			elif item["id"] == "gps_tracker":
				tracker_seized = true

	var extra_taken: int = 0
	if underpaid and int(next["cash"]["outer_pocket"]["cfa"]) > 0:
		extra_taken = int(next["cash"]["outer_pocket"]["cfa"])
		next["cash"]["outer_pocket"]["cfa"] = 0

	return {
		"next": next,
		"cash_taken_cfa": actually_paid + extra_taken,
		"phone_seized": phone_seized,
		"tracker_seized": tracker_seized,
		"escalation": mini(100, escalation),
	}
