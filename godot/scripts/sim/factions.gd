class_name FactionsSim
extends RefCounted


static func create_initial_companions() -> Array[Dictionary]:
	return [
		{"id": "austin", "name": "Austin", "origin": "Edo State, Nigeria (35)", "cfa": 5000, "water_liters": 4.0, "morale": 85, "trust": 65, "injured": false, "detained": false, "alive": true},
		{"id": "samuel", "name": "Samuel", "origin": "Akure, Ondo State (30)", "cfa": 0, "water_liters": 0.0, "morale": 48, "trust": 60, "injured": false, "detained": false, "alive": true},
		{"id": "bamidele", "name": "Bamidele", "origin": "Akure, Ondo State (25)", "cfa": 0, "water_liters": 0.0, "morale": 42, "trust": 55, "injured": false, "detained": false, "alive": true},
		{"id": "oumarou", "name": "Oumarou", "origin": "Niger Republic (22)", "cfa": 0, "water_liters": 2.5, "morale": 60, "trust": 50, "injured": false, "detained": false, "alive": true},
	]


static func create_initial_connection_man() -> Dictionary:
	return {
		"name": "Alhaji Buzu",
		"home_hub": "Agadez",
		"responsiveness": 55,
		"distance_decay": 0,
		"promises_broken": 4,
	}


static func advance_broker_decay(broker: Dictionary, leg_progress: float) -> Dictionary:
	var next: Dictionary = broker.duplicate()
	var decay: int = mini(100, roundi(leg_progress * 85.0))
	next["distance_decay"] = decay
	next["responsiveness"] = maxi(5, roundi(55.0 - float(decay) * 0.6))
	return next


static func apply_water_share(companions: Array[Dictionary]) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for c in companions:
		var copy: Dictionary = c.duplicate()
		if copy["id"] == "samuel" or copy["id"] == "bamidele":
			copy["water_liters"] = snappedf(float(copy["water_liters"]) + 0.75, 0.01)
			copy["morale"] = mini(100, int(copy["morale"]) + 22)
			copy["trust"] = mini(100, int(copy["trust"]) + 25)
		out.append(copy)
	return out


static func apply_checkpoint_bailout(companions: Array[Dictionary], bailed_out: bool) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for c in companions:
		var copy: Dictionary = c.duplicate()
		if copy["id"] == "samuel" or copy["id"] == "bamidele":
			if bailed_out:
				copy["detained"] = false
				copy["morale"] = mini(100, int(copy["morale"]) + 20)
				copy["trust"] = mini(100, int(copy["trust"]) + 30)
			else:
				copy["detained"] = true
				copy["morale"] = maxi(0, int(copy["morale"]) - 35)
				copy["trust"] = maxi(0, int(copy["trust"]) - 30)
		out.append(copy)
	return out
