#pragma once
// Project "47 Days" — Unreal Engine 5.4+ C++ DataTable, Simulation Core & Visual Fidelity Types
// Aligned with TypeScript SimCore (src/sim/types.ts), docs/05_TECHNICAL_AND_PRODUCTION_SPEC.md,
// and the "GTA 6 Fidelity Target" rendering spec (Lumen Hardware GI, Nanite, VSM, TSR/DLSS,
// MetaHuman dynamic weathering, Chaos Cloth, Motion Matching, Gaea/PCG, FFT Ocean, MassEntity).

#include "CoreMinimal.h"
#include "Engine/DataTable.h"
#include "Project47DaysTypes.generated.h"

UENUM(BlueprintType)
enum class EProtagonistMode : uint8
{
    Migrant    UMETA(DisplayName = "Grounded Migrant (Primary)"),
    Journalist UMETA(DisplayName = "Undercover Journalist (Documentary Mode)")
};

UENUM(BlueprintType)
enum class EStorageSlot : uint8
{
    OuterPocket UMETA(DisplayName = "Outer Pocket (Decoy)"),
    TorsoPocket UMETA(DisplayName = "Tailored Torso Pocket"),
    GarriSack   UMETA(DisplayName = "12.5kg Garri Sack")
};

UENUM(BlueprintType)
enum class EResistanceOutcome : uint8
{
    DignityVictory    UMETA(DisplayName = "Dignity Victory"),
    Deescalated       UMETA(DisplayName = "De-escalated"),
    AssaultInjury     UMETA(DisplayName = "Assault Injury"),
    SevereRetaliation UMETA(DisplayName = "Severe Retaliation")
};

UENUM(BlueprintType)
enum class EMotionMatchingLocomotionTag : uint8
{
    IdleExhausted   UMETA(DisplayName = "Idle — Exhausted / Dehydrated"),
    WalkWeighted    UMETA(DisplayName = "Walk — Encumbered (12.5kg Garri Sack)"),
    CrouchStealth   UMETA(DisplayName = "Crouch — Checkpoint / Dune Stealth"),
    SprintDesperate UMETA(DisplayName = "Sprint — Evasion / Scramble"),
    ProneDune       UMETA(DisplayName = "Prone — Konza Headlight Freeze"),
    BracedVehicle   UMETA(DisplayName = "Braced — 160 km/h Tundra Spare Tyre")
};

UENUM(BlueprintType)
enum class ECorridorBiome : uint8
{
    SahelUrbanHub      UMETA(DisplayName = "Sahel Urban Hub (Kano / Agadez)"),
    SaharaOpenDunes    UMETA(DisplayName = "Sahara Open Dunes (Gaea Nanite Terrain)"),
    MilitaryCheckpoint UMETA(DisplayName = "Desert Military Checkpoint (Séguédine)"),
    LibyanTownHub      UMETA(DisplayName = "Libyan Oasis / Urban Hub (Al Gatrun / Sabha / Tripoli)"),
    MediterraneanSea   UMETA(DisplayName = "Mediterranean Night Swells (FFT Ocean)")
};

USTRUCT(BlueprintType)
struct FPhysiologyState
{
    GENERATED_BODY()

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Physiology")
    float Hydration = 82.0f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Physiology")
    float Stamina = 88.0f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Physiology")
    float WaterLiters = 5.0f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Physiology")
    float AmbientTempC = 39.0f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Physiology")
    float ThermalStress = 18.0f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Physiology")
    float Wakefulness = 88.0f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Physiology")
    bool bHeadwrapIntact = true;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Physiology")
    int32 Day = 21;
};

/**
 * Runtime parameters pushed to MPC_CharacterWeathering on the MetaHuman Master Material
 * (M_Protagonist_Master) and Chaos Cloth solver every frame.
 */
USTRUCT(BlueprintType)
struct FCharacterWeatheringParams
{
    GENERATED_BODY()

    /** Skin roughness modulated by thermal stress (0.58 dry -> 0.16 drenched in sweat). */
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Character|Weathering")
    float SweatRoughness = 0.52f;

    /** Normalized sweat sheen mask [0..1] for forehead/neck micro-specular highlights. */
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Character|Weathering")
    float SweatIntensity = 0.15f;

    /** World-Aligned Z-Mask [0..1] depositing warm Sahara ochre dust on upward-facing cloth/skin. */
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Character|Weathering")
    float SaharaDustZMask = 0.25f;

    /** Sea spray & wave saturation [0..1] darkening garment albedo and lowering roughness. */
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Character|Weathering")
    float SeaWetness = 0.0f;

    /** Chaos Cloth wind turbulence alpha [0..1] driving headwrap & tunic flutter. */
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Character|ChaosCloth")
    float ClothWindAlpha = 0.15f;
};

/**
 * UE5.4+ Sky Atmosphere Mie scattering & Volumetric Fog profile per biome/sandstorm state.
 */
USTRUCT(BlueprintType)
struct FBiomeAtmosphereProfile
{
    GENERATED_BODY()

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Environment|Atmosphere")
    FLinearColor FogInscatteringColor = FLinearColor(0.68f, 0.45f, 0.24f, 1.0f);

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Environment|Atmosphere")
    float VolumetricFogExtinctionScale = 0.45f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Environment|Atmosphere")
    float SkyMieScatteringScale = 0.004f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Environment|Atmosphere")
    float SkyMieAnisotropy = 0.82f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Environment|Atmosphere")
    float HeatHazeDistortion = 0.15f;
};

/**
 * FFT Ocean shader & buoyancy state for Chapter 3 Mediterranean sequences.
 */
USTRUCT(BlueprintType)
struct FFFTOceanState
{
    GENERATED_BODY()

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Environment|Ocean")
    bool bOceanActive = false;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Environment|Ocean")
    float SignificantWaveHeightMeters = 1.6f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Environment|Ocean")
    float Choppiness = 0.72f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Environment|Ocean")
    float SubsurfaceScatteringIntensity = 0.48f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Environment|Ocean")
    float DinghyBuoyancyPitchDeg = 0.0f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Environment|Ocean")
    float DinghyBuoyancyRollDeg = 0.0f;
};

/**
 * Optimization guardrail enforcing LODs, MassEntity crowd caps, and scoped open-zone hub budgets.
 */
USTRUCT(BlueprintType)
struct FScopedHubRenderBudget
{
    GENERATED_BODY()

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Optimization|Guardrail")
    float MaxHubStreamingRadiusMeters = 250.0f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Optimization|Guardrail")
    int32 MassEntityCrowdCap = 48;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Optimization|Guardrail")
    float PCGScatterDensityMultiplier = 1.0f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Optimization|Guardrail")
    int32 NonNaniteMaxLOD = 3;
};

USTRUCT(BlueprintType)
struct FCorridorLocationRow : public FTableRowBase
{
    GENERATED_BODY()

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "World")
    FName LocationId;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "World")
    FText DisplayName;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "World")
    FString Country;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "World")
    int32 ActNumber = 1;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "World")
    float MinTempC = 14.0f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "World")
    float MaxTempC = 48.0f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "World|UE5Fidelity")
    ECorridorBiome Biome = ECorridorBiome::SaharaOpenDunes;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "World|UE5Fidelity")
    FScopedHubRenderBudget RenderBudget;
};
