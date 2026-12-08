class_name SaharaWorld
extends Node3D

# Procedural Godot 4 3D Viewport for Project "47 Days":
# Renders undulating Sahara desert, overloaded black Toyota Tundra cargo bed,
# dynamic Sahara sandstorm fog, oncoming acacia thorn branch, Séguédine checkpoint
# perimeter with sweeping searchlight cone, and Mediterranean night swells.

var _env: Environment
var _world_env: WorldEnvironment
var _sun: DirectionalLight3D
var _spot: SpotLight3D
var _camera: Camera3D
var _ground: MeshInstance3D
var _ground_mat: StandardMaterial3D
var _truck_root: Node3D
var _checkpoint_root: Node3D
var _thorn_branch: Node3D
var _base_bg: Color = Color(0.16, 0.10, 0.07)
var _base_fog: float = 0.022
var _current_scene: String = ""
var _time: float = 0.0

const STORM_DAY_COLOR := Color(0.78, 0.56, 0.30)
const STORM_NIGHT_COLOR := Color(0.32, 0.22, 0.13)


func _ready() -> void:
	_setup_environment()
	_setup_camera_and_lights()
	_build_ground()
	_build_tundra_bed()
	_build_checkpoint_props()
	_build_thorn_branch()
	apply_atmosphere("title")


func _setup_environment() -> void:
	_world_env = WorldEnvironment.new()
	_env = Environment.new()
	_env.background_mode = Environment.BG_COLOR
	_env.background_color = _base_bg
	_env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	_env.ambient_light_color = Color(0.84, 0.61, 0.40)
	_env.ambient_light_energy = 0.65
	_env.fog_enabled = true
	_env.fog_mode = Environment.FOG_MODE_EXPONENTIAL
	_env.fog_light_color = _base_bg
	_env.fog_density = _base_fog
	_world_env.environment = _env
	add_child(_world_env)


func _setup_camera_and_lights() -> void:
	_camera = Camera3D.new()
	_camera.fov = 62.0
	_camera.position = Vector3(0.0, 2.35, 1.35)
	add_child(_camera)

	_sun = DirectionalLight3D.new()
	_sun.rotation_degrees = Vector3(-42.0, 28.0, 0.0)
	_sun.light_energy = 1.25
	add_child(_sun)

	_spot = SpotLight3D.new()
	_spot.position = Vector3(6.0, 6.2, -16.0)
	_spot.spot_range = 65.0
	_spot.spot_angle = 26.0
	_spot.light_color = Color(1.0, 0.94, 0.78)
	_spot.light_energy = 0.0
	add_child(_spot)


func _build_ground() -> void:
	var plane := PlaneMesh.new()
	plane.size = Vector2(180.0, 220.0)
	plane.subdivide_width = 32
	plane.subdivide_depth = 36

	_ground_mat = StandardMaterial3D.new()
	_ground_mat.albedo_color = Color(0.54, 0.38, 0.24)
	_ground_mat.roughness = 0.96

	_ground = MeshInstance3D.new()
	_ground.mesh = plane
	_ground.material_override = _ground_mat
	add_child(_ground)


func _make_box(size: Vector3, pos: Vector3, color: Color) -> MeshInstance3D:
	var mesh := BoxMesh.new()
	mesh.size = size
	var mat := StandardMaterial3D.new()
	mat.albedo_color = color
	mat.roughness = 0.88
	var inst := MeshInstance3D.new()
	inst.mesh = mesh
	inst.material_override = mat
	inst.position = pos
	return inst


func _build_tundra_bed() -> void:
	_truck_root = Node3D.new()
	add_child(_truck_root)

	var body_col := Color(0.09, 0.09, 0.11)
	var sack_col := Color(0.48, 0.39, 0.28)
	var keg_col := Color(0.76, 0.54, 0.17)

	# Cab & bed floor
	_truck_root.add_child(_make_box(Vector3(2.15, 1.35, 1.8), Vector3(0.0, 1.45, -2.6), body_col))
	_truck_root.add_child(_make_box(Vector3(2.10, 0.25, 3.2), Vector3(0.0, 0.92, -0.1), body_col))

	# Heavy garri & cargo sacks
	for p in [Vector3(-0.55, 1.35, -0.9), Vector3(0.52, 1.38, -0.85), Vector3(0.0, 1.42, -0.15), Vector3(-0.6, 1.32, 0.55), Vector3(0.58, 1.35, 0.6)]:
		_truck_root.add_child(_make_box(Vector3(0.85, 0.55, 1.0), p, sack_col))

	# Yellow 5L/20L water & fuel kegs
	_truck_root.add_child(_make_box(Vector3(0.32, 0.42, 0.22), Vector3(-0.98, 1.55, -0.6), keg_col))
	_truck_root.add_child(_make_box(Vector3(0.32, 0.42, 0.22), Vector3(0.98, 1.55, -0.35), keg_col))

	# Spare tyre rim perch
	var tyre_mesh := TorusMesh.new()
	tyre_mesh.inner_radius = 0.30
	tyre_mesh.outer_radius = 0.52
	var tyre_mat := StandardMaterial3D.new()
	tyre_mat.albedo_color = Color(0.11, 0.11, 0.12)
	var tyre := MeshInstance3D.new()
	tyre.mesh = tyre_mesh
	tyre.material_override = tyre_mat
	tyre.position = Vector3(0.0, 1.66, 1.15)
	_truck_root.add_child(tyre)

	# Hunched companion silhouettes
	for cx in [-0.58, 0.56]:
		_truck_root.add_child(_make_box(Vector3(0.38, 0.65, 0.34), Vector3(cx, 1.92, -0.5), Color(0.16, 0.13, 0.11)))


func _build_checkpoint_props() -> void:
	_checkpoint_root = Node3D.new()
	_checkpoint_root.visible = false
	add_child(_checkpoint_root)

	var metal_col := Color(0.29, 0.27, 0.25)
	var red_col := Color(0.61, 0.22, 0.16)
	var crate_col := Color(0.36, 0.29, 0.21)
	var guard_col := Color(0.18, 0.20, 0.19)

	# Barrier & watchtower
	_checkpoint_root.add_child(_make_box(Vector3(0.3, 1.5, 0.3), Vector3(-3.2, 0.75, -9.0), metal_col))
	_checkpoint_root.add_child(_make_box(Vector3(6.4, 0.14, 0.14), Vector3(0.0, 1.25, -9.0), red_col))
	_checkpoint_root.add_child(_make_box(Vector3(3.2, 2.8, 2.6), Vector3(5.4, 1.4, -12.5), metal_col))

	# Soldiers + Officer
	for sx in [-1.4, 1.8]:
		_checkpoint_root.add_child(_make_box(Vector3(0.42, 1.75, 0.35), Vector3(sx, 0.88, -7.2), guard_col))
	_checkpoint_root.add_child(_make_box(Vector3(0.45, 1.78, 0.35), Vector3(0.0, 0.89, -5.1), guard_col))

	# West back-cover cargo crates (-5.2, -2.4)
	_checkpoint_root.add_child(_make_box(Vector3(1.5, 1.05, 1.2), Vector3(-5.6, 0.52, -2.7), crate_col))
	_checkpoint_root.add_child(_make_box(Vector3(1.1, 0.78, 1.0), Vector3(-4.5, 0.39, -2.0), crate_col))

	# East perimeter dune mound
	_checkpoint_root.add_child(_make_box(Vector3(3.4, 1.1, 2.8), Vector3(8.8, 0.55, -8.8), Color(0.36, 0.30, 0.23)))


func _build_thorn_branch() -> void:
	_thorn_branch = Node3D.new()
	_thorn_branch.visible = false
	_thorn_branch.add_child(_make_box(Vector3(5.2, 0.14, 0.14), Vector3(0.6, 2.55, 0.0), Color(0.23, 0.17, 0.11)))
	add_child(_thorn_branch)


func apply_atmosphere(scene_id: String) -> void:
	_current_scene = scene_id
	if scene_id == "title" or scene_id == "agadez_prep":
		_base_bg = Color(0.16, 0.10, 0.07)
		_base_fog = 0.022
		_sun.light_color = Color(1.0, 0.61, 0.33)
		_sun.light_energy = 1.35
		_ground_mat.albedo_color = Color(0.54, 0.38, 0.24)
		_truck_root.visible = true
		_checkpoint_root.visible = false
		_spot.light_energy = 0.0
	elif scene_id == "convoy_night" or scene_id == "quicksand":
		_base_bg = Color(0.035, 0.043, 0.063)
		_base_fog = 0.030
		_sun.light_color = Color(0.62, 0.71, 0.84)
		_sun.light_energy = 0.50
		_ground_mat.albedo_color = Color(0.29, 0.25, 0.20)
		_truck_root.visible = true
		_checkpoint_root.visible = false
		_spot.light_energy = 0.0
	elif scene_id == "breakdown_midday" or scene_id == "al_gatrun_park":
		_base_bg = Color(0.86, 0.76, 0.61)
		_base_fog = 0.018
		_sun.light_color = Color(1.0, 0.96, 0.88)
		_sun.light_energy = 2.30
		_ground_mat.albedo_color = Color(0.81, 0.69, 0.52)
		_truck_root.visible = true
		_checkpoint_root.visible = false
		_spot.light_energy = 0.0
	elif scene_id == "mediterranean_launch":
		_base_bg = Color(0.02, 0.04, 0.08)
		_base_fog = 0.032
		_sun.light_color = Color(0.53, 0.69, 0.85)
		_sun.light_energy = 0.55
		_ground_mat.albedo_color = Color(0.04, 0.12, 0.20)
		_truck_root.visible = false
		_checkpoint_root.visible = false
		_spot.light_energy = 8.0
	elif scene_id == "checkpoint_seguedine":
		_base_bg = Color(0.04, 0.045, 0.055)
		_base_fog = 0.032
		_sun.light_color = Color(0.53, 0.60, 0.69)
		_sun.light_energy = 0.35
		_ground_mat.albedo_color = Color(0.28, 0.24, 0.21)
		_truck_root.visible = false
		_checkpoint_root.visible = true
		_spot.light_energy = 10.0
	else:
		_base_bg = Color(0.11, 0.08, 0.07)
		_base_fog = 0.025
		_sun.light_color = Color(0.90, 0.61, 0.39)
		_sun.light_energy = 0.95
		_ground_mat.albedo_color = Color(0.43, 0.33, 0.23)
		_truck_root.visible = scene_id == "tripoli_disguise"
		_checkpoint_root.visible = false
		_spot.light_energy = 0.0

	_env.background_color = _base_bg
	_env.fog_light_color = _base_bg
	_env.fog_density = _base_fog


func update_visuals(
	dt: float,
	scene_id: String,
	speed_factor: float,
	ducking: bool,
	sandstorm: float,
	thorn_progress: float,
	player_pos: Vector2,
	crouching: bool,
	searchlight_x: float
) -> void:
	_time += dt
	if scene_id != _current_scene:
		apply_atmosphere(scene_id)

	# Dynamic Sahara Sandstorm fog surge
	var storm: float = clampf(sandstorm, 0.0, 1.0)
	var storm_col: Color = STORM_DAY_COLOR if scene_id == "breakdown_midday" else STORM_NIGHT_COLOR
	var blended: Color = _base_bg.lerp(storm_col, storm * 0.88)
	_env.background_color = blended
	_env.fog_light_color = blended
	_env.fog_density = _base_fog + storm * 0.085

	# Truck rattle at 160 km/h
	if _truck_root.visible:
		var shake: float = speed_factor * 0.055 + storm * 0.03
		_truck_root.position.y = sin(_time * 24.0) * shake

	# Camera positioning
	if scene_id == "checkpoint_seguedine":
		var target_y: float = 1.02 if crouching else 1.65
		_camera.position.x = lerpf(_camera.position.x, player_pos.x, minf(1.0, dt * 8.0))
		_camera.position.y = lerpf(_camera.position.y, target_y, minf(1.0, dt * 8.0))
		_camera.position.z = lerpf(_camera.position.z, player_pos.y, minf(1.0, dt * 8.0))
		_camera.look_at(Vector3(player_pos.x * 0.4, 1.25, -9.0))
	else:
		var base_y: float = 1.45 if scene_id == "breakdown_midday" else 2.35
		if ducking:
			base_y -= 0.72
		var swell: float = sin(_time * 2.2) * 0.25 if scene_id == "mediterranean_launch" else 0.0
		_camera.position = Vector3(sin(_time * 1.4) * (0.04 + storm * 0.08), base_y + swell, 1.35)
		_camera.look_at(Vector3(0.0, 1.55 if not ducking else 1.15, -18.0))

	# Thorn branch approach
	if thorn_progress >= 0.0:
		_thorn_branch.visible = true
		_thorn_branch.position.z = lerpf(-28.0, 2.2, thorn_progress)
	else:
		_thorn_branch.visible = false

	# Sweeping searchlight target
	if _spot.light_energy > 0.1:
		_spot.look_at(Vector3(searchlight_x, 0.4, -3.5))
