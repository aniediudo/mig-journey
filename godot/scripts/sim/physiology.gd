class_name PhysiologySim
extends RefCounted

const CFA_TO_NGN: float = 3.0
const LYD_TO_NGN: float = 172.4

const REASONS_TO_STAY_ALIVE: Array[String] = [
	"1. Your mother still waits for a voice note confirming you reached Sabha.",
	"2. The tailor who sewed your hidden pocket did not stitch a shroud.",
	"3. If you sleep, you fall off. If you fall off, nobody stops the Tundra.",
	"4. Two pairs of hands gripped the same rope—stay awake so you do not drag the next man.",
	"5. Dawn is less than four hours away; the desert wind always breaks before sunrise.",
	"6. You still have your passport dry inside the lining.",
	"7. Every mile past Agadez is one mile you refused to surrender to lies.",
	"8. Samuel and Bamidele have no water keg—they need someone thinking clearly.",
	"9. Count the stars above the Kaouar escarpment; keep your eyes fixed above the dust.",
	"10. Breathe through the turban cloth; sand in the lungs makes sleep come faster.",
	"11. Remember the sound of rain on zinc roofs back home.",
	"12. Remember the smell of roasted plantain at dusk.",
	"13. Tighten your knuckles on the hemp rope until the pain wakes your wrists.",
	"14. Do not let Alhaji Buzu profit from your disappearance.",
	"15. Oumarou is watching your shoulders—if you sway, he braces you.",
	"16. The truck driver will not slow down below 150 km/h; your grip is your only seatbelt.",
	"17. Count ten slow breaths, then check the horizon for low acacia thorns.",
	"18. You promised yourself you would witness the truth and return to speak it.",
	"19. Your legs are cramped, not broken—shift weight inside the spare tyre rim.",
	"20. Stay awake for one more minute. Just one more minute.",
]


static func create_initial() -> Dictionary:
	return {
		"hydration": 82.0,
		"stamina": 88.0,
		"water_liters": 5.0,
		"ambient_temp_c": 39.0,
		"thermal_stress": 18.0,
		"wakefulness": 88.0,
		"injury": 0.0,
		"illness_risk": 5.0,
		"headwrap_intact": true,
		"day": 21,
	}


static func compute_sandstorm_intensity(scene_id: String, elapsed_seconds: float) -> float:
	if scene_id == "convoy_night":
		if elapsed_seconds < 10.0 or elapsed_seconds > 26.0:
			return 0.0
		var phase: float = (elapsed_seconds - 10.0) / 16.0
		return clampf(sin(phase * PI) * 0.92, 0.0, 1.0)
	if scene_id == "breakdown_midday":
		if elapsed_seconds < 4.0 or elapsed_seconds > 18.0:
			return 0.0
		var phase_day: float = (elapsed_seconds - 4.0) / 14.0
		return clampf(sin(phase_day * PI) * 0.78, 0.0, 1.0)
	return 0.0


static func tick(
	state: Dictionary,
	dt: float,
	in_shade: bool,
	exertion: float,
	night_convoy: bool,
	sandstorm_intensity: float = 0.0
) -> Dictionary:
	var next: Dictionary = state.duplicate()
	var heat_factor: float = maxf(0.0, (float(next["ambient_temp_c"]) - 30.0) / 20.0)
	var shade_mult: float = 0.35 if in_shade else 1.0
	var headwrap_pen: float = 1.0 if bool(next["headwrap_intact"]) else 1.35
	var storm: float = clampf(sandstorm_intensity, 0.0, 1.0)

	var hyd_drain: float = (
		0.18
		+ heat_factor * 0.55 * shade_mult * headwrap_pen
		+ exertion * 0.65
		+ storm * 0.45 * headwrap_pen
	) * dt
	next["hydration"] = clampf(float(next["hydration"]) - hyd_drain, 0.0, 100.0)

	if exertion > 0.12 or storm > 0.3:
		var stam_drain: float = (exertion * 7.8 + storm * 2.4 + heat_factor * exertion * 2.2) * dt
		next["stamina"] = clampf(float(next["stamina"]) - stam_drain, 0.0, 100.0)
	else:
		var recovery_base: float = 5.4 if in_shade else 2.8
		var hyd_factor: float = clampf(float(next["hydration"]) / 80.0, 0.25, 1.0)
		next["stamina"] = clampf(float(next["stamina"]) + recovery_base * hyd_factor * dt, 0.0, 100.0)

	if float(next["ambient_temp_c"]) >= 36.0 and not in_shade:
		var heat_gain: float = (0.35 + heat_factor * 0.85 + storm * 0.25) * headwrap_pen * dt
		next["thermal_stress"] = clampf(float(next["thermal_stress"]) + heat_gain, 0.0, 100.0)
	else:
		var cool_rate: float = 0.7 if in_shade else 0.45
		next["thermal_stress"] = clampf(float(next["thermal_stress"]) - cool_rate * dt, 0.0, 100.0)

	if night_convoy:
		var fatigue_drain: float = (1.65 + (100.0 - float(next["hydration"])) * 0.015) * dt
		next["wakefulness"] = clampf(float(next["wakefulness"]) - fatigue_drain, 0.0, 100.0)

	return next


static func drink_from_keg(state: Dictionary, liters: float) -> Dictionary:
	var actual: float = minf(float(state["water_liters"]), maxf(0.0, liters))
	var next: Dictionary = state.duplicate()
	if actual > 0.0:
		next["water_liters"] = snappedf(float(state["water_liters"]) - actual, 0.01)
		next["hydration"] = clampf(float(state["hydration"]) + actual * 42.0, 0.0, 100.0)
		next["stamina"] = clampf(float(state["stamina"]) + actual * 18.0, 0.0, 100.0)
		next["thermal_stress"] = clampf(float(state["thermal_stress"]) - actual * 16.0, 0.0, 100.0)
	return {"next": next, "drank_liters": actual}


static func drink_shared_cup(state: Dictionary) -> Dictionary:
	var next: Dictionary = state.duplicate()
	next["hydration"] = clampf(float(state["hydration"]) + 24.0, 0.0, 100.0)
	next["illness_risk"] = clampf(float(state["illness_risk"]) + 28.0, 0.0, 100.0)
	return next


static func recite_reason(state: Dictionary) -> Dictionary:
	var next: Dictionary = state.duplicate()
	next["wakefulness"] = clampf(float(state["wakefulness"]) + 22.0, 0.0, 100.0)
	return next


static func apply_thorn_strike(state: Dictionary) -> Dictionary:
	var next: Dictionary = state.duplicate()
	next["injury"] = clampf(float(state["injury"]) + 22.0, 0.0, 100.0)
	next["headwrap_intact"] = false
	next["wakefulness"] = clampf(float(state["wakefulness"]) + 12.0, 0.0, 100.0)
	return next
