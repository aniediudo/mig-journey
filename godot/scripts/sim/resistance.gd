class_name ResistanceSim
extends RefCounted


static func calculate_group_solidarity(companions: Array[Dictionary]) -> int:
	var active: Array[Dictionary] = []
	for c in companions:
		if bool(c["alive"]) and not bool(c["detained"]):
			active.append(c)
	if active.is_empty():
		return 15

	var total: float = 0.0
	for c in active:
		total += float(c["morale"]) * 0.5 + float(c["trust"]) * 0.5
	var avg: float = total / float(active.size())
	var cohesion_bonus: float = minf(12.0, float(active.size()) * 3.0)
	return clampi(roundi(avg + cohesion_bonus), 0, 100)


static func resolve(
	action: String,
	group_solidarity: int,
	threat_threshold: int,
	player_stamina: float,
	armed_threat: bool
) -> Dictionary:
	if action == "comply_quietly":
		return {
			"outcome": "deescalated",
			"injury_delta": 0.0,
			"stamina_delta": -6.0,
			"solidarity_delta": -4,
			"escalation_delta": -10,
			"summary": "You lowered your gaze and complied. The aggressor moved on without escalating.",
		}

	var stamina_bonus: float = 6.0 if player_stamina >= 40.0 else -8.0
	var collective_bonus: float = 10.0 if action == "collective_sitdown" else 0.0
	var armed_penalty: float = -16.0 if armed_threat else 0.0
	var effective_power: float = float(group_solidarity) + stamina_bonus + collective_bonus + armed_penalty
	var margin: float = effective_power - float(threat_threshold)

	if margin >= 8.0:
		return {
			"outcome": "dignity_victory",
			"injury_delta": 0.0,
			"stamina_delta": -12.0,
			"solidarity_delta": 14,
			"escalation_delta": -12,
			"summary": "Your companions closed ranks behind you. Stunned by the collective refusal, the aggressor backed off.",
		}
	if margin >= -8.0:
		return {
			"outcome": "deescalated",
			"injury_delta": 6.0,
			"stamina_delta": -15.0,
			"solidarity_delta": 6,
			"escalation_delta": 5,
			"summary": "Tempers flared and hands grabbed collars, but others stepped between you before blows escalated.",
		}
	if not armed_threat or margin >= -24.0:
		return {
			"outcome": "assault_injury",
			"injury_delta": 22.0,
			"stamina_delta": -20.0,
			"solidarity_delta": -6,
			"escalation_delta": 24,
			"summary": "Without enough collective backing, the pushback drew a heavy beating across your ribs and shoulders.",
		}
	return {
		"outcome": "severe_retaliation",
		"injury_delta": 38.0,
		"stamina_delta": -28.0,
		"solidarity_delta": -14,
		"escalation_delta": 45,
		"summary": "Defying an armed guard alone triggered violent retaliation—rifle butts drove you into the sand.",
	}


static func apply_solidarity_delta(companions: Array[Dictionary], delta: int) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for c in companions:
		var copy: Dictionary = c.duplicate()
		if bool(copy["alive"]) and not bool(copy["detained"]):
			copy["morale"] = clampi(int(copy["morale"]) + delta, 0, 100)
			copy["trust"] = clampi(int(copy["trust"]) + roundi(float(delta) * 0.7), 0, 100)
		out.append(copy)
	return out
