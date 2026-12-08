class_name SaharaWorld
extends Node3D

# Procedural Godot 4 3D Viewport for Project "47 Days" ("GTA 6 Fidelity" Procedural Parity):
# - ProceduralSkyMaterial + ACES Filmic tonemapping + real directional shadows
# - Sculpted Gaea-inspired Sahara dunes with carved tire ruts & FastNoiseLite sand-ripple normal map
# - Articulated Over-the-Shoulder protagonist rig with dynamic Sweat (roughness),
#   Sahara Dust (upward-facing Z-mask proxy), Sea Wetness, and cloth wind sway
# - PCG-style roadside boulders, acacia scrub, and fuel drum debris
# - Upgraded Toyota Tundra cargo bed & concrete Séguédine checkpoint
# - Animated Gerstner/FFT-inspired Mediterranean Ocean shader with SSS crest tint & dinghy bow

var _env: Environment
var _world_env: WorldEnvironment
var _sky_mat: ProceduralSkyMaterial
var _sun: DirectionalLight3D
var _spot: SpotLight3D
var _camera: Camera3D
var _ground: MeshInstance3D
var _ground_mat: StandardMaterial3D
var _ocean: MeshInstance3D
var _ocean_mat: ShaderMaterial
var _dinghy_root: Node3D
var _scatter_root: Node3D
var _truck_root: Node3D
var _checkpoint_root: Node3D
var _thorn_branch: Node3D

# Articulated protagonist rig & dynamic weathering materials
var _protagonist_root: Node3D
var _p_torso: Node3D
var _p_cloth_tail: MeshInstance3D
var _p_left_arm: Node3D
var _p_right_arm: Node3D
var _p_left_leg: Node3D
var _p_right_leg: Node3D
var _p_skin_mat: StandardMaterial3D
var _p_tunic_mat: StandardMaterial3D
var _p_dust_shoulder_mat: StandardMaterial3D
var _p_headwrap_mat: StandardMaterial3D

var _base_bg: Color = Color(0.18, 0.11, 0.08)
var _base_fog: float = 0.018
var _current_scene: String = ""
var _time: float = 0.0
var _prev_player_pos: Vector2 = Vector2(0.0, 1.8)
var _stride_phase: float = 0.0

const STORM_DAY_COLOR := Color(0.78, 0.56, 0.30)
const STORM_NIGHT_COLOR := Color(0.32, 0.22, 0.13)
const BASE_TUNIC_COLOR := Color(0.29, 0.33, 0.38)
const DUST_OCHRE_COLOR := Color(0.72, 0.55, 0.35)
const WET_DARK_COLOR := Color(0.12, 0.16, 0.20)
const BASE_WRAP_COLOR := Color(0.61, 0.49, 0.36)


func _ready() -> void:
	_setup_environment()
	_setup_camera_and_lights()
	_build_sculpted_ground()
	_build_mediterranean_ocean()
	_build_dinghy_bow()
	_build_roadside_scatter()
	_build_tundra_bed()
	_build_protagonist_rig()
	_build_checkpoint_props()
	_build_thorn_branch()
	apply_atmosphere("title")


func _setup_environment() -> void:
	_world_env = WorldEnvironment.new()
	_env = Environment.new()

	_sky_mat = ProceduralSkyMaterial.new()
	_sky_mat.sky_top_color = Color(0.11, 0.12, 0.19)
	_sky_mat.sky_horizon_color = Color(0.76, 0.44, 0.22)
	_sky_mat.ground_bottom_color = Color(0.22, 0.15, 0.09)
	_sky_mat.ground_horizon_color = Color(0.55, 0.35, 0.19)
	_sky_mat.sun_angle_max = 18.0
	_sky_mat.sun_curve = 0.12

	var sky := Sky.new()
	sky.sky_material = _sky_mat

	_env.background_mode = Environment.BG_SKY
	_env.sky = sky
	_env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	_env.ambient_light_sky_contribution = 0.72
	_env.tonemap_mode = Environment.TONE_MAPPER_ACES
	_env.tonemap_exposure = 1.08
	_env.glow_enabled = true
	_env.glow_intensity = 0.35
	_env.glow_bloom = 0.08
	_env.fog_enabled = true
	_env.fog_mode = Environment.FOG_MODE_EXPONENTIAL
	_env.fog_light_color = _base_bg
	_env.fog_density = _base_fog

	_world_env.environment = _env
	add_child(_world_env)


func _setup_camera_and_lights() -> void:
	_camera = Camera3D.new()
	_camera.fov = 58.0
	_camera.position = Vector3(0.0, 2.35, 1.35)
	add_child(_camera)

	_sun = DirectionalLight3D.new()
	_sun.rotation_degrees = Vector3(-28.0, 24.0, 0.0)
	_sun.light_energy = 1.85
	_sun.shadow_enabled = true
	add_child(_sun)

	_spot = SpotLight3D.new()
	_spot.position = Vector3(5.4, 5.4, -12.5)
	_spot.spot_range = 70.0
	_spot.spot_angle = 26.0
	_spot.light_color = Color(1.0, 0.94, 0.78)
	_spot.light_energy = 0.0
	_spot.shadow_enabled = true
	add_child(_spot)


func _build_sculpted_ground() -> void:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)

	var nx := 56
	var nz := 64
	var size_x := 190.0
	var size_z := 220.0

	var heights: Array[float] = []
	heights.resize((nx + 1) * (nz + 1))

	for iz in range(nz + 1):
		var vz := (float(iz) / float(nz) - 0.5) * size_z
		for ix in range(nx + 1):
			var vx := (float(ix) / float(nx) - 0.5) * size_x
			var macro_dune := sin(vx * 0.065) * cos(vz * 0.048) * 1.45 + sin(vx * 0.16 + vz * 0.11) * 0.36
			var rut_l := exp(-pow((vx + 1.05) / 0.55, 2.0)) * 0.16
			var rut_r := exp(-pow((vx - 1.05) / 0.55, 2.0)) * 0.16
			var track_flat := minf(1.0, pow(absf(vx) / 6.2, 1.3))
			var ridge := maxf(0.0, (absf(vx) - 24.0) * 0.09)
			heights[iz * (nx + 1) + ix] = macro_dune * track_flat + ridge - (rut_l + rut_r)

	for iz in range(nz):
		for ix in range(nx):
			var i00 := iz * (nx + 1) + ix
			var i10 := i00 + 1
			var i01 := (iz + 1) * (nx + 1) + ix
			var i11 := i01 + 1

			var x0 := (float(ix) / float(nx) - 0.5) * size_x
			var x1 := (float(ix + 1) / float(nx) - 0.5) * size_x
			var z0 := (float(iz) / float(nz) - 0.5) * size_z
			var z1 := (float(iz + 1) / float(nz) - 0.5) * size_z

			var p00 := Vector3(x0, heights[i00], z0)
			var p10 := Vector3(x1, heights[i10], z0)
			var p01 := Vector3(x0, heights[i01], z1)
			var p11 := Vector3(x1, heights[i11], z1)

			var uv00 := Vector2(float(ix) * 0.4, float(iz) * 0.4)
			var uv10 := Vector2(float(ix + 1) * 0.4, float(iz) * 0.4)
			var uv01 := Vector2(float(ix) * 0.4, float(iz + 1) * 0.4)
			var uv11 := Vector2(float(ix + 1) * 0.4, float(iz + 1) * 0.4)

			st.set_uv(uv00); st.add_vertex(p00)
			st.set_uv(uv10); st.add_vertex(p10)
			st.set_uv(uv11); st.add_vertex(p11)

			st.set_uv(uv00); st.add_vertex(p00)
			st.set_uv(uv11); st.add_vertex(p11)
			st.set_uv(uv01); st.add_vertex(p01)

	st.generate_normals()

	# Procedural FastNoiseLite sand-ripple normal map
	var noise := FastNoiseLite.new()
	noise.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	noise.frequency = 0.06
	noise.fractal_octaves = 3
	var norm_tex := NoiseTexture2D.new()
	norm_tex.width = 256
	norm_tex.height = 256
	norm_tex.seamless = true
	norm_tex.as_normal_map = true
	norm_tex.bump_strength = 4.2
	norm_tex.noise = noise

	_ground_mat = StandardMaterial3D.new()
	_ground_mat.albedo_color = Color(0.60, 0.43, 0.27)
	_ground_mat.roughness = 0.92
	_ground_mat.normal_enabled = true
	_ground_mat.normal_texture = norm_tex
	_ground_mat.normal_scale = 0.85

	_ground = MeshInstance3D.new()
	_ground.mesh = st.commit()
	_ground.material_override = _ground_mat
	add_child(_ground)


func _build_mediterranean_ocean() -> void:
	var plane := PlaneMesh.new()
	plane.size = Vector2(220.0, 220.0)
	plane.subdivide_width = 64
	plane.subdivide_depth = 64

	var shader := Shader.new()
	shader.code = """
shader_type spatial;
render_mode cull_back, specular_schlick_ggx;

uniform float u_time = 0.0;
varying float v_crest;

void vertex() {
	float w1 = sin(VERTEX.x * 0.19 + u_time * 1.65) * 0.48;
	float w2 = cos(VERTEX.z * 0.26 - u_time * 1.32) * 0.38;
	float w3 = sin((VERTEX.x + VERTEX.z) * 0.42 + u_time * 2.4) * 0.18;
	VERTEX.y += w1 + w2 + w3;
	v_crest = clamp((w1 + w2 + w3 + 0.6) * 0.55, 0.0, 1.0);
	float dx = cos(VERTEX.x * 0.19 + u_time * 1.65) * 0.09 + cos((VERTEX.x + VERTEX.z) * 0.42 + u_time * 2.4) * 0.07;
	float dz = -sin(VERTEX.z * 0.26 - u_time * 1.32) * 0.10 + cos((VERTEX.x + VERTEX.z) * 0.42 + u_time * 2.4) * 0.07;
	NORMAL = normalize(vec3(-dx, 1.0, -dz));
}

void fragment() {
	vec3 deep_col = vec3(0.015, 0.05, 0.095);
	vec3 sss_col = vec3(0.08, 0.29, 0.37);
	ALBEDO = mix(deep_col, sss_col, v_crest * 0.72);
	ROUGHNESS = 0.14;
	SPECULAR = 0.85;
}
"""
	_ocean_mat = ShaderMaterial.new()
	_ocean_mat.shader = shader

	_ocean = MeshInstance3D.new()
	_ocean.mesh = plane
	_ocean.material_override = _ocean_mat
	_ocean.position.y = 0.05
	_ocean.visible = false
	add_child(_ocean)


func _build_dinghy_bow() -> void:
	_dinghy_root = Node3D.new()
	_dinghy_root.visible = false
	add_child(_dinghy_root)

	var tube_mat := StandardMaterial3D.new()
	tube_mat.albedo_color = Color(0.11, 0.13, 0.16)
	tube_mat.roughness = 0.26

	for sx in [-1.05, 1.05]:
		var cyl := CylinderMesh.new()
		cyl.top_radius = 0.28
		cyl.bottom_radius = 0.28
		cyl.height = 4.2
		var inst := MeshInstance3D.new()
		inst.mesh = cyl
		inst.material_override = tube_mat
		inst.rotation.x = PI * 0.5
		inst.position = Vector3(sx, 0.75, -0.8)
		_dinghy_root.add_child(inst)

	_dinghy_root.add_child(_make_box(Vector3(1.85, 0.12, 3.8), Vector3(0.0, 0.42, -0.9), Color(0.06, 0.09, 0.12), 0.22))


func _make_box(size: Vector3, pos: Vector3, color: Color, rough: float = 0.88, metal: float = 0.0) -> MeshInstance3D:
	var mesh := BoxMesh.new()
	mesh.size = size
	var mat := StandardMaterial3D.new()
	mat.albedo_color = color
	mat.roughness = rough
	mat.metallic = metal
	var inst := MeshInstance3D.new()
	inst.mesh = mesh
	inst.material_override = mat
	inst.position = pos
	return inst


func _make_capsule(radius: float, height: float, pos: Vector3, mat: Material) -> MeshInstance3D:
	var mesh := CapsuleMesh.new()
	mesh.radius = radius
	mesh.height = height
	var inst := MeshInstance3D.new()
	inst.mesh = mesh
	inst.material_override = mat
	inst.position = pos
	return inst


func _build_protagonist_rig() -> void:
	_protagonist_root = Node3D.new()
	_protagonist_root.visible = false
	add_child(_protagonist_root)

	_p_skin_mat = StandardMaterial3D.new()
	_p_skin_mat.albedo_color = Color(0.36, 0.23, 0.14)
	_p_skin_mat.roughness = 0.54

	_p_tunic_mat = StandardMaterial3D.new()
	_p_tunic_mat.albedo_color = BASE_TUNIC_COLOR
	_p_tunic_mat.roughness = 0.88

	_p_dust_shoulder_mat = StandardMaterial3D.new()
	_p_dust_shoulder_mat.albedo_color = BASE_TUNIC_COLOR.lerp(DUST_OCHRE_COLOR, 0.35)
	_p_dust_shoulder_mat.roughness = 0.94

	_p_headwrap_mat = StandardMaterial3D.new()
	_p_headwrap_mat.albedo_color = BASE_WRAP_COLOR
	_p_headwrap_mat.roughness = 0.90

	var trouser_mat := StandardMaterial3D.new()
	trouser_mat.albedo_color = Color(0.15, 0.14, 0.13)
	trouser_mat.roughness = 0.92

	_p_torso = Node3D.new()
	_p_torso.position.y = 0.94
	_protagonist_root.add_child(_p_torso)

	var chest := _make_capsule(0.20, 0.68, Vector3(0.0, 0.26, 0.0), _p_tunic_mat)
	chest.scale = Vector3(1.15, 1.0, 0.78)
	_p_torso.add_child(chest)

	# Upward-facing dusty shoulder mantle (World-Aligned Z-Mask proxy)
	var yoke_mesh := CylinderMesh.new()
	yoke_mesh.top_radius = 0.22
	yoke_mesh.bottom_radius = 0.25
	yoke_mesh.height = 0.14
	var yoke := MeshInstance3D.new()
	yoke.mesh = yoke_mesh
	yoke.material_override = _p_dust_shoulder_mat
	yoke.position = Vector3(0.0, 0.44, 0.0)
	yoke.scale = Vector3(1.15, 1.0, 0.76)
	_p_torso.add_child(yoke)

	# Head + Saharan headwrap + animated flowing cloth tail
	var head_mesh := SphereMesh.new()
	head_mesh.radius = 0.125
	head_mesh.height = 0.27
	var head := MeshInstance3D.new()
	head.mesh = head_mesh
	head.material_override = _p_skin_mat
	head.position = Vector3(0.0, 0.68, 0.0)
	_p_torso.add_child(head)

	var wrap_mesh := TorusMesh.new()
	wrap_mesh.inner_radius = 0.08
	wrap_mesh.outer_radius = 0.165
	var wrap := MeshInstance3D.new()
	wrap.mesh = wrap_mesh
	wrap.material_override = _p_headwrap_mat
	wrap.position = Vector3(0.0, 0.74, 0.0)
	_p_torso.add_child(wrap)

	var tail_mesh := BoxMesh.new()
	tail_mesh.size = Vector3(0.11, 0.34, 0.025)
	_p_cloth_tail = MeshInstance3D.new()
	_p_cloth_tail.mesh = tail_mesh
	_p_cloth_tail.material_override = _p_headwrap_mat
	_p_cloth_tail.position = Vector3(0.06, 0.54, 0.13)
	_p_torso.add_child(_p_cloth_tail)

	# Articulated arms
	_p_left_arm = Node3D.new()
	_p_left_arm.position = Vector3(-0.27, 0.44, 0.0)
	_p_left_arm.add_child(_make_capsule(0.058, 0.34, Vector3(0.0, -0.15, 0.0), _p_tunic_mat))
	_p_left_arm.add_child(_make_capsule(0.046, 0.30, Vector3(0.0, -0.40, 0.0), _p_skin_mat))
	_p_torso.add_child(_p_left_arm)

	_p_right_arm = Node3D.new()
	_p_right_arm.position = Vector3(0.27, 0.44, 0.0)
	_p_right_arm.add_child(_make_capsule(0.058, 0.34, Vector3(0.0, -0.15, 0.0), _p_tunic_mat))
	_p_right_arm.add_child(_make_capsule(0.046, 0.30, Vector3(0.0, -0.40, 0.0), _p_skin_mat))
	_p_torso.add_child(_p_right_arm)

	# Articulated legs
	_p_left_leg = Node3D.new()
	_p_left_leg.position = Vector3(-0.11, 0.94, 0.0)
	_p_left_leg.add_child(_make_capsule(0.072, 0.84, Vector3(0.0, -0.44, 0.0), trouser_mat))
	_protagonist_root.add_child(_p_left_leg)

	_p_right_leg = Node3D.new()
	_p_right_leg.position = Vector3(0.11, 0.94, 0.0)
	_p_right_leg.add_child(_make_capsule(0.072, 0.84, Vector3(0.0, -0.44, 0.0), trouser_mat))
	_protagonist_root.add_child(_p_right_leg)


func _build_roadside_scatter() -> void:
	_scatter_root = Node3D.new()
	add_child(_scatter_root)

	var rock_col := Color(0.43, 0.33, 0.24)
	var scrub_col := Color(0.27, 0.26, 0.16)
	var drum_col := Color(0.36, 0.21, 0.15)

	for i in range(36):
		var side := -1.0 if i % 2 == 0 else 1.0
		var h1 := fposmod(absf(sin(float(i) * 12.9898) * 43758.5453), 1.0)
		var h2 := fposmod(absf(sin(float(i) * 78.233 + 1.7) * 24634.6345), 1.0)
		var x := side * (6.8 + h1 * 26.0)
		var z := -90.0 + float(i) * 3.4 + (h2 - 0.5) * 3.5

		if i % 3 == 0:
			var r := 0.5 + h2 * 1.1
			var rock := _make_box(Vector3(r * 1.4, r * 0.7, r * 1.2), Vector3(x, r * 0.28, z), rock_col, 0.96)
			rock.rotation = Vector3(h1 * 0.4, h2 * 3.1, 0.0)
			_scatter_root.add_child(rock)
		elif i % 3 == 1:
			var bush := SphereMesh.new()
			bush.radius = 0.65 + h1 * 0.45
			bush.height = 0.85
			var mat := StandardMaterial3D.new()
			mat.albedo_color = scrub_col
			mat.roughness = 0.95
			var inst := MeshInstance3D.new()
			inst.mesh = bush
			inst.material_override = mat
			inst.position = Vector3(x, 0.55, z)
			_scatter_root.add_child(inst)
		elif i % 6 == 2:
			var drum := CylinderMesh.new()
			drum.top_radius = 0.30
			drum.bottom_radius = 0.30
			drum.height = 0.86
			var dmat := StandardMaterial3D.new()
			dmat.albedo_color = drum_col
			dmat.roughness = 0.72
			dmat.metallic = 0.35
			var dinst := MeshInstance3D.new()
			dinst.mesh = drum
			dinst.material_override = dmat
			dinst.position = Vector3(side * (5.4 + h1 * 4.2), 0.34, z)
			dinst.rotation.z = PI * 0.5 if h2 > 0.5 else 0.12
			_scatter_root.add_child(dinst)


func _build_tundra_bed() -> void:
	_truck_root = Node3D.new()
	add_child(_truck_root)

	var body_col := Color(0.10, 0.11, 0.13)
	var glass_col := Color(0.07, 0.11, 0.15)
	var sack_col := Color(0.50, 0.41, 0.30)
	var keg_col := Color(0.79, 0.56, 0.16)

	# Cab, rear window glass, bed floor & side walls
	_truck_root.add_child(_make_box(Vector3(2.20, 1.38, 1.85), Vector3(0.0, 1.48, -2.6), body_col, 0.48, 0.45))
	_truck_root.add_child(_make_box(Vector3(1.75, 0.52, 0.08), Vector3(0.0, 1.78, -1.66), glass_col, 0.12, 0.85))
	_truck_root.add_child(_make_box(Vector3(2.15, 0.25, 3.25), Vector3(0.0, 0.92, -0.1), body_col, 0.55, 0.35))
	for sx in [-1.05, 1.05]:
		_truck_root.add_child(_make_box(Vector3(0.10, 0.58, 3.25), Vector3(sx, 1.28, -0.1), body_col, 0.52, 0.4))

	# Heavy garri & cargo sacks
	for p in [Vector3(-0.55, 1.35, -0.9), Vector3(0.52, 1.38, -0.85), Vector3(0.0, 1.42, -0.15), Vector3(-0.6, 1.32, 0.55), Vector3(0.58, 1.35, 0.6)]:
		_truck_root.add_child(_make_box(Vector3(0.85, 0.55, 1.0), p, sack_col, 0.95))

	# Yellow 5L/20L water & fuel kegs
	_truck_root.add_child(_make_box(Vector3(0.32, 0.42, 0.22), Vector3(-0.98, 1.55, -0.6), keg_col, 0.45))
	_truck_root.add_child(_make_box(Vector3(0.32, 0.42, 0.22), Vector3(0.98, 1.55, -0.35), keg_col, 0.45))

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

	# Articulated companion silhouettes with desert headwraps
	var comp_mat := StandardMaterial3D.new()
	comp_mat.albedo_color = Color(0.19, 0.17, 0.16)
	comp_mat.roughness = 0.92
	var wrap_mat := StandardMaterial3D.new()
	wrap_mat.albedo_color = Color(0.56, 0.45, 0.33)
	wrap_mat.roughness = 0.90
	for cx in [-0.58, 0.56]:
		_truck_root.add_child(_make_capsule(0.19, 0.62, Vector3(cx, 1.92, -0.5), comp_mat))
		var h := SphereMesh.new()
		h.radius = 0.13
		h.height = 0.26
		var hi := MeshInstance3D.new()
		hi.mesh = h
		hi.material_override = wrap_mat
		hi.position = Vector3(cx, 2.30, -0.52)
		_truck_root.add_child(hi)


func _build_checkpoint_props() -> void:
	_checkpoint_root = Node3D.new()
	_checkpoint_root.visible = false
	add_child(_checkpoint_root)

	var concrete_col := Color(0.34, 0.31, 0.28)
	var red_col := Color(0.61, 0.22, 0.16)
	var crate_col := Color(0.36, 0.29, 0.21)
	var sandbag_col := Color(0.49, 0.42, 0.32)
	var guard_col := Color(0.18, 0.21, 0.19)

	_checkpoint_root.add_child(_make_box(Vector3(0.32, 1.55, 0.32), Vector3(-3.2, 0.78, -9.0), concrete_col))
	_checkpoint_root.add_child(_make_box(Vector3(6.4, 0.14, 0.14), Vector3(0.0, 1.25, -9.0), red_col, 0.65))
	_checkpoint_root.add_child(_make_box(Vector3(3.4, 3.0, 2.8), Vector3(5.4, 1.5, -12.5), concrete_col))

	for s in range(4):
		_checkpoint_root.add_child(_make_box(Vector3(0.65, 0.32, 0.38), Vector3(2.4 + float(s) * 0.62, 0.25, -8.5), sandbag_col, 0.96))

	var guard_mat := StandardMaterial3D.new()
	guard_mat.albedo_color = guard_col
	guard_mat.roughness = 0.88
	for sx in [-1.4, 1.8]:
		_checkpoint_root.add_child(_make_capsule(0.22, 1.48, Vector3(sx, 0.90, -7.2), guard_mat))
	_checkpoint_root.add_child(_make_capsule(0.23, 1.52, Vector3(0.0, 0.91, -5.1), guard_mat))

	# Warm kerosene lantern at officer post
	var lamp := OmniLight3D.new()
	lamp.position = Vector3(0.35, 1.45, -4.7)
	lamp.light_color = Color(1.0, 0.71, 0.36)
	lamp.light_energy = 2.6
	lamp.omni_range = 8.5
	_checkpoint_root.add_child(lamp)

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
	var is_ocean := scene_id == "mediterranean_launch"
	_ocean.visible = is_ocean
	_dinghy_root.visible = is_ocean
	_ground.visible = not is_ocean
	_scatter_root.visible = (not is_ocean) and scene_id != "tripoli_disguise"

	if scene_id == "title" or scene_id == "agadez_prep":
		_base_bg = Color(0.22, 0.13, 0.09)
		_base_fog = 0.017
		_sky_mat.sky_top_color = Color(0.11, 0.12, 0.20)
		_sky_mat.sky_horizon_color = Color(0.78, 0.44, 0.22)
		_sun.rotation_degrees = Vector3(-18.0, 26.0, 0.0)
		_sun.light_color = Color(1.0, 0.65, 0.36)
		_sun.light_energy = 1.90
		_ground_mat.albedo_color = Color(0.60, 0.43, 0.27)
		_truck_root.visible = true
		_checkpoint_root.visible = false
		_spot.light_energy = 0.0
	elif scene_id == "convoy_night" or scene_id == "quicksand":
		_base_bg = Color(0.035, 0.048, 0.075)
		_base_fog = 0.025
		_sky_mat.sky_top_color = Color(0.02, 0.03, 0.06)
		_sky_mat.sky_horizon_color = Color(0.09, 0.13, 0.19)
		_sun.rotation_degrees = Vector3(-36.0, -24.0, 0.0)
		_sun.light_color = Color(0.66, 0.76, 0.90)
		_sun.light_energy = 0.65
		_ground_mat.albedo_color = Color(0.32, 0.27, 0.22)
		_truck_root.visible = true
		_checkpoint_root.visible = false
		_spot.light_energy = 0.0
	elif scene_id == "breakdown_midday" or scene_id == "al_gatrun_park":
		_base_bg = Color(0.88, 0.78, 0.62)
		_base_fog = 0.015
		_sky_mat.sky_top_color = Color(0.29, 0.47, 0.66)
		_sky_mat.sky_horizon_color = Color(0.93, 0.84, 0.68)
		_sun.rotation_degrees = Vector3(-62.0, 18.0, 0.0)
		_sun.light_color = Color(1.0, 0.97, 0.90)
		_sun.light_energy = 2.55
		_ground_mat.albedo_color = Color(0.84, 0.72, 0.55)
		_truck_root.visible = true
		_checkpoint_root.visible = false
		_spot.light_energy = 0.0
	elif is_ocean:
		_base_bg = Color(0.02, 0.045, 0.085)
		_base_fog = 0.026
		_sky_mat.sky_top_color = Color(0.015, 0.03, 0.06)
		_sky_mat.sky_horizon_color = Color(0.06, 0.13, 0.22)
		_sun.rotation_degrees = Vector3(-34.0, 22.0, 0.0)
		_sun.light_color = Color(0.60, 0.75, 0.91)
		_sun.light_energy = 0.75
		_truck_root.visible = false
		_checkpoint_root.visible = false
		_spot.light_energy = 9.0
	elif scene_id == "checkpoint_seguedine":
		_base_bg = Color(0.04, 0.048, 0.062)
		_base_fog = 0.026
		_sky_mat.sky_top_color = Color(0.02, 0.03, 0.05)
		_sky_mat.sky_horizon_color = Color(0.10, 0.11, 0.14)
		_sun.light_color = Color(0.56, 0.64, 0.74)
		_sun.light_energy = 0.45
		_ground_mat.albedo_color = Color(0.30, 0.26, 0.22)
		_truck_root.visible = false
		_checkpoint_root.visible = true
		_spot.light_energy = 11.0
	else:
		_base_bg = Color(0.13, 0.09, 0.07)
		_base_fog = 0.022
		_sky_mat.sky_top_color = Color(0.13, 0.11, 0.13)
		_sky_mat.sky_horizon_color = Color(0.60, 0.38, 0.22)
		_sun.light_color = Color(0.95, 0.66, 0.42)
		_sun.light_energy = 1.25
		_ground_mat.albedo_color = Color(0.48, 0.37, 0.26)
		_truck_root.visible = scene_id == "tripoli_disguise"
		_checkpoint_root.visible = false
		_spot.light_energy = 0.0

	_env.fog_light_color = _base_bg
	_env.fog_density = _base_fog


func _update_protagonist(dt: float, scene_id: String, player_pos: Vector2, crouching: bool, ducking: bool, storm: float, speed_factor: float) -> void:
	var show_ots := scene_id in ["checkpoint_seguedine", "konza_trek", "bags_no_triage", "sabha_lodge", "braq_farm"]
	_protagonist_root.visible = show_ots
	if not show_ots:
		return

	# Dynamic Sweat (roughness), World-Aligned Sahara Dust & Sea Wetness PBR
	var thermal := float(GameState.physiology.get("thermal_stress", 20.0))
	var heat_norm := clampf((thermal - 10.0) / 85.0, 0.0, 1.0)
	var dust_mask := clampf(0.32 + storm * 0.68, 0.0, 1.0)
	var sea_wet := 0.78 if scene_id == "mediterranean_launch" else 0.0

	_p_skin_mat.roughness = lerpf(0.56, 0.16, heat_norm)
	_p_tunic_mat.albedo_color = BASE_TUNIC_COLOR.lerp(DUST_OCHRE_COLOR, dust_mask * 0.38).lerp(WET_DARK_COLOR, sea_wet * 0.55)
	_p_tunic_mat.roughness = lerpf(0.90, 0.18, sea_wet)
	_p_dust_shoulder_mat.albedo_color = BASE_TUNIC_COLOR.lerp(DUST_OCHRE_COLOR, minf(1.0, 0.35 + dust_mask * 0.65))
	_p_headwrap_mat.albedo_color = BASE_WRAP_COLOR.lerp(DUST_OCHRE_COLOR, dust_mask * 0.45)

	# Grounded procedural stride & crouch posture (Motion Matching proxy)
	var delta_pos := player_pos - _prev_player_pos
	var move_speed := delta_pos.length() / maxf(0.001, dt)
	_prev_player_pos = player_pos
	_protagonist_root.position = Vector3(player_pos.x, 0.0, player_pos.y)

	if move_speed > 0.15:
		_stride_phase += dt * minf(11.0, 5.5 + move_speed * 1.4)
		var target_yaw := atan2(-delta_pos.x, -delta_pos.y)
		_protagonist_root.rotation.y = lerp_angle(_protagonist_root.rotation.y, target_yaw, minf(1.0, dt * 8.0))
	else:
		_stride_phase += dt * 1.8

	var is_crouch := crouching or ducking
	var swing := sin(_stride_phase) * 0.52 if move_speed > 0.15 else 0.0
	_p_torso.position.y = (0.68 if is_crouch else 0.94) + sin(_time * 2.4) * 0.02
	_p_torso.rotation.x = 0.36 if is_crouch else (0.14 if move_speed > 0.15 else 0.06)
	_p_left_leg.rotation.x = swing
	_p_right_leg.rotation.x = -swing
	_p_left_arm.rotation.x = -swing * 0.7
	_p_right_arm.rotation.x = swing * 0.7

	# Chaos-Cloth-inspired headwrap tail wind flutter
	var wind_alpha := maxf(storm, maxf(speed_factor * 0.85, 0.12))
	_p_cloth_tail.rotation.x = 0.22 + wind_alpha * 0.55 + sin(_time * (5.0 + wind_alpha * 10.0)) * 0.16 * wind_alpha
	_p_cloth_tail.rotation.z = cos(_time * (4.0 + wind_alpha * 8.0)) * 0.14 * wind_alpha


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
	_env.fog_light_color = blended
	_env.fog_density = _base_fog + storm * 0.085

	# Ocean shader time & buoyant dinghy pitch/roll
	if _ocean.visible:
		_ocean_mat.set_shader_parameter("u_time", _time)
		_dinghy_root.position.y = sin(_time * 1.85) * 0.22
		_dinghy_root.rotation.x = sin(_time * 1.85) * 0.08
		_dinghy_root.rotation.z = cos(_time * 1.35) * 0.10

	# Forward motion illusion on scatter during 160 km/h convoy
	if speed_factor > 0.05 and _scatter_root.visible:
		_scatter_root.position.z = fmod(_scatter_root.position.z + speed_factor * 26.0 * dt, 32.0)
	else:
		_scatter_root.position.z = 0.0

	# Truck rattle at 160 km/h
	if _truck_root.visible:
		var shake: float = speed_factor * 0.055 + storm * 0.03
		_truck_root.position.y = sin(_time * 24.0) * shake

	_update_protagonist(dt, scene_id, player_pos, crouching, ducking, storm, speed_factor)

	# Camera positioning: Over-the-Shoulder (OTS) in spatial/hub scenes vs. First-Person vehicle/sea
	if scene_id == "checkpoint_seguedine":
		var target_y: float = 1.38 if crouching else 1.78
		_camera.position.x = lerpf(_camera.position.x, player_pos.x + 0.62, minf(1.0, dt * 8.0))
		_camera.position.y = lerpf(_camera.position.y, target_y, minf(1.0, dt * 8.0))
		_camera.position.z = lerpf(_camera.position.z, player_pos.y + 2.35, minf(1.0, dt * 8.0))
		_camera.look_at(Vector3(player_pos.x * 0.55, 1.05 if crouching else 1.42, player_pos.y - 10.0))
	elif _protagonist_root.visible:
		var target_y: float = 1.35 if ducking else 1.82
		_camera.position = Vector3(0.68 + sin(_time * 1.1) * 0.04, target_y, 4.15)
		_camera.look_at(Vector3(0.0, 1.0 if ducking else 1.4, -12.0))
	else:
		var base_y: float = 1.45 if scene_id == "breakdown_midday" else 2.35
		if ducking:
			base_y -= 0.72
		var swell: float = sin(_time * 1.85) * 0.24 if _ocean.visible else 0.0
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
