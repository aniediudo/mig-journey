class_name StealthSim
extends RefCounted

const MIN_X: float = -9.0
const MAX_X: float = 9.0
const MIN_Z: float = -12.0
const MAX_Z: float = 4.0

const ZONE_OFFICER := Vector2(0.0, -4.5)
const ZONE_BACK_COVER := Vector2(-5.2, -2.4)
const ZONE_BYPASS := Vector2(7.0, -10.2)


static func create_initial() -> Dictionary:
	return {
		"player_x": 0.0,
		"player_z": 2.4,
		"crouching": false,
		"sprinting": false,
		"detection": 0.0,
		"searchlight_x": 0.0,
		"in_spotlight": false,
		"in_soldier_vision": false,
		"sack_stashed_at_back": false,
		"active_zone": "none",
		"caught_by_spotlight": false,
	}


static func detect_zone(px: float, pz: float) -> String:
	var p := Vector2(px, pz)
	if p.distance_to(ZONE_OFFICER) <= 2.3:
		return "officer"
	if p.distance_to(ZONE_BACK_COVER) <= 2.2:
		return "back_cover"
	if p.distance_to(ZONE_BYPASS) <= 2.5:
		return "perimeter_bypass"
	return "none"


static func step(
	state: Dictionary,
	move_x: float,
	move_z: float,
	crouching: bool,
	sprinting: bool,
	dt: float,
	elapsed_seconds: float,
	stamina: float
) -> Dictionary:
	var next: Dictionary = state.duplicate()
	var can_sprint: bool = sprinting and not crouching and stamina > 8.0
	var speed: float = 1.9 if crouching else (5.1 if can_sprint else 3.3)

	var dir := Vector2(move_x, move_z)
	var moving: bool = dir.length() > 0.01
	if moving:
		dir = dir.normalized()

	var px: float = clampf(float(next["player_x"]) + dir.x * speed * dt, MIN_X, MAX_X)
	var pz: float = clampf(float(next["player_z"]) + dir.y * speed * dt, MIN_Z, MAX_Z)
	var beam_x: float = sin(elapsed_seconds * 0.72) * 6.8

	var in_beam_x: bool = absf(px - beam_x) < 2.25
	var in_beam_z: bool = pz > -10.5 and pz < 1.2
	var in_spotlight: bool = in_beam_x and in_beam_z

	var in_soldier_vision: bool = (
		Vector2(px, pz).distance_to(Vector2(-1.4, -7.2)) < 2.9
		or Vector2(px, pz).distance_to(Vector2(1.8, -7.2)) < 2.9
	)

	var det: float = float(next["detection"])
	if in_spotlight:
		var mult: float = 0.65 if crouching else (1.45 if can_sprint else 1.0)
		det = clampf(det + 44.0 * mult * dt, 0.0, 100.0)
	elif in_soldier_vision:
		var mult_v: float = 0.55 if crouching else 1.15
		det = clampf(det + 34.0 * mult_v * dt, 0.0, 100.0)
	else:
		det = clampf(det - 18.0 * dt, 0.0, 100.0)

	var exertion: float = 0.0
	if moving:
		exertion = 0.95 if can_sprint else (0.28 if crouching else 0.45)

	next["player_x"] = px
	next["player_z"] = pz
	next["crouching"] = crouching
	next["sprinting"] = can_sprint
	next["detection"] = det
	next["searchlight_x"] = beam_x
	next["in_spotlight"] = in_spotlight
	next["in_soldier_vision"] = in_soldier_vision
	next["active_zone"] = detect_zone(px, pz)
	next["caught_by_spotlight"] = det >= 100.0

	return {"next": next, "exertion": exertion}
