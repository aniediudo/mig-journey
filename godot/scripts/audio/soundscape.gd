class_name SoundscapeAudio
extends Node

# Procedural Godot 4 AudioStreamGenerator soundscape:
# Real-time desert wind, Tundra engine rumble, and optional 2650 Hz tinnitus drone.

var _player: AudioStreamPlayer
var _playback: AudioStreamGeneratorPlayback
var _sample_rate: float = 22050.0
var _engine_phase: float = 0.0
var _tin_phase: float = 0.0
var _wind_lp: float = 0.0

var muted: bool = false
var tinnitus_enabled: bool = true
var wind_level: float = 0.25
var engine_speed: float = 0.0
var stress_level: float = 0.0
var sandstorm_intensity: float = 0.0


func _ready() -> void:
	_player = AudioStreamPlayer.new()
	var gen := AudioStreamGenerator.new()
	gen.mix_rate = _sample_rate
	gen.buffer_length = 0.12
	_player.stream = gen
	_player.volume_db = -10.0
	add_child(_player)
	_player.play()
	_playback = _player.get_stream_playback() as AudioStreamGeneratorPlayback


func set_muted(value: bool) -> void:
	muted = value
	_player.volume_db = -80.0 if muted else -10.0


func _process(_delta: float) -> void:
	if _playback == null or muted:
		return
	var frames: int = _playback.get_frames_available()
	if frames <= 0:
		return

	var storm: float = clampf(sandstorm_intensity, 0.0, 1.0)
	var wind_gain: float = 0.04 + wind_level * 0.14 + storm * 0.22
	var wind_alpha: float = 0.06 + storm * 0.16
	var eng_freq: float = 38.0 + engine_speed * 54.0
	var eng_gain: float = engine_speed * 0.16
	var tin_gain: float = (maxf(0.0, stress_level - 0.55) * 0.045) if tinnitus_enabled else 0.0

	for _i in range(frames):
		# Low-pass filtered noise for desert wind & sandstorm howl
		var white: float = randf_range(-1.0, 1.0)
		_wind_lp = lerpf(_wind_lp, white, wind_alpha)
		var sample: float = _wind_lp * wind_gain

		# Sawtooth Tundra engine rumble
		if eng_gain > 0.001:
			_engine_phase = fmod(_engine_phase + eng_freq / _sample_rate, 1.0)
			sample += (_engine_phase * 2.0 - 1.0) * eng_gain

		# Optional 2650 Hz dehydration/exhaustion tinnitus drone
		if tin_gain > 0.0005:
			_tin_phase = fmod(_tin_phase + 2650.0 / _sample_rate, 1.0)
			sample += sin(_tin_phase * TAU) * tin_gain

		sample = clampf(sample, -0.85, 0.85)
		_playback.push_frame(Vector2(sample, sample))
