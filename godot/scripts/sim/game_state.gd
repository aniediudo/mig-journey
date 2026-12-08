extends Node

# Autoload singleton: GameState
# Holds full Chapters 1-3 campaign state and loads res://data/locations.json.

const SABHA_RELEASE_LYD: int = 640
const SABHA_EXPEDITE_LYD: int = 1700
const SABHA_DOUBLE_SPEND_LYD: int = 2340
const TRIPOLI_EXIT_FEE_LYD: int = 1350

var mode: String = "migrant" # "migrant" or "journalist"
var scene_id: String = "title"
var tinnitus_enabled: bool = true
var reduced_vignette: bool = false

var physiology: Dictionary = {}
var concealment: Dictionary = {}
var companions: Array[Dictionary] = []
var connection_man: Dictionary = {}
var locations_data: Array = []

var sandstorm_intensity: float = 0.0
var reasons_recited: int = 0
var thorns_dodged: int = 0
var thorns_hit: int = 0
var quicksand_progress: float = 0.0
var quicksand_pushback_done: bool = false
var shared_water_at_breakdown: bool = false
var fallen_from_truck: bool = false
var collapsed_from_dehydration: bool = false

var checkpoint: Dictionary = {}
var chapter2: Dictionary = {}
var chapter3: Dictionary = {}
var journal: Array[Dictionary] = []


func _ready() -> void:
	_load_locations_datatable()
	reset_campaign("migrant")


func _load_locations_datatable() -> void:
	var path: String = "res://data/locations.json"
	if not FileAccess.file_exists(path):
		return
	var f := FileAccess.open(path, FileAccess.READ)
	if f == null:
		return
	var parsed: Variant = JSON.parse_string(f.get_as_text())
	if typeof(parsed) == TYPE_DICTIONARY and parsed.has("locations"):
		locations_data = parsed["locations"]


func reset_campaign(new_mode: String = "migrant") -> void:
	mode = new_mode
	scene_id = "title"
	physiology = PhysiologySim.create_initial()
	concealment = ConcealmentSim.create_initial(mode)
	companions = FactionsSim.create_initial_companions()
	connection_man = FactionsSim.create_initial_connection_man()
	sandstorm_intensity = 0.0
	reasons_recited = 0
	thorns_dodged = 0
	thorns_hit = 0
	quicksand_progress = 0.0
	quicksand_pushback_done = false
	shared_water_at_breakdown = false
	fallen_from_truck = false
	collapsed_from_dehydration = false

	checkpoint = {
		"paid_self": false,
		"stealth_bypassed": false,
		"spotlight_spotted": false,
		"bailed_out_companions": false,
		"sack_placement": "back",
		"phone_seized": false,
		"tracker_seized": false,
		"cash_taken_cfa": 0,
	}

	var triage_items: Array[Dictionary] = [
		{"id": "passport", "label": "Nigerian Passport", "time": 5, "grabbed": false, "critical": true},
		{"id": "phone", "label": "Smartphone (Buried in Garri)", "time": 6, "grabbed": false, "critical": true},
		{"id": "garri_cash", "label": "Rolled Dinars & CFA", "time": 7, "grabbed": false, "critical": true},
		{"id": "milk_cash", "label": "Milk-Sachet Cash", "time": 6, "grabbed": false, "critical": false},
		{"id": "shawl", "label": "Cold-Night Shawl", "time": 3, "grabbed": false, "critical": false},
	]
	if mode == "journalist":
		triage_items.insert(2, {"id": "notes", "label": "Backup Field Notes & SIMs", "time": 4, "grabbed": false, "critical": true})

	chapter2 = {
		"tranke_attempted": false,
		"tranke_evaded": false,
		"tranke_captured": false,
		"trek_km": 0.0,
		"sweeps_dodged": 0,
		"sweeps_spotted": 0,
		"aminu_helped": false,
		"triage_seconds": 30,
		"triage_items": triage_items,
		"lyd_balance": 2500,
		"double_spent_umar": false,
		"refused_phone_scam": false,
		"sent_to_ghetto": false,
	}

	chapter3 = {
		"braq_attempted": false,
		"braq_outcome": "",
		"tripoli_exit_paid": false,
		"truck_noise": 0.0,
		"truck_passed": false,
		"boat_water": 18.0,
		"boat_progress": 0.0,
		"ending": "",
	}

	journal = [
		{
			"day": 21,
			"location": "Agadez, Niger",
			"text": "Eighteen days stranded in Agadez on bread and soaked garri. Tonight the black Toyota Tundra finally rolls north.",
		}
	]


func add_journal(location: String, text: String) -> void:
	journal.append({
		"day": int(physiology["day"]),
		"location": location,
		"text": text,
	})
