#pragma once
// Project "47 Days" — UE 5.4+ Visual Fidelity & Weathering Subsystem ("GTA 6 Fidelity Target")
// Bridges deterministic SimCore state (FPhysiologyState, Sandstorm, Biome) to:
//   - MetaHuman Master Material (MPC_CharacterWeathering: Sweat, World-Aligned Z-Mask Dust, Sea Wetness)
//   - Chaos Cloth turbulence
//   - UE5 Motion Matching locomotion tag selection
//   - Sky Atmosphere Mie Scattering & Volumetric Fog
//   - FFT Ocean SSS & Buoyancy parameters

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "Project47DaysTypes.h"
#include "Project47VisualFidelity.generated.h"

class UMaterialParameterCollection;

UCLASS()
class UProject47VisualFidelitySubsystem : public UWorldSubsystem
{
    GENERATED_BODY()

public:
    /** Material Parameter Collection asset driving M_Protagonist_Master (MetaHuman + Garments). */
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Fidelity|Materials")
    TObjectPtr<UMaterialParameterCollection> CharacterWeatheringMPC;

    /** Computes dynamic Sweat Roughness, Sahara Dust Z-Mask, Sea Wetness, and Chaos Cloth wind. */
    UFUNCTION(BlueprintPure, Category = "Fidelity|Character")
    static FCharacterWeatheringParams ComputeCharacterWeathering(
        const FPhysiologyState& Physiology,
        ECorridorBiome Biome,
        float SandstormIntensity,
        float VehicleSpeedKmh,
        float SeaWaterLevel01);

    /** Resolves UE5 Motion Matching locomotion database tag from physiological & stealth state. */
    UFUNCTION(BlueprintPure, Category = "Fidelity|Animation")
    static EMotionMatchingLocomotionTag SelectMotionMatchingTag(
        const FPhysiologyState& Physiology,
        bool bInVehicle,
        bool bCrouching,
        bool bProne,
        bool bSprinting,
        bool bCarryingGarriSack);

    /** Computes Sky Atmosphere Mie scattering & Volumetric Fog parameters for current biome & dust. */
    UFUNCTION(BlueprintPure, Category = "Fidelity|Environment")
    static FBiomeAtmosphereProfile ComputeAtmosphereProfile(
        ECorridorBiome Biome,
        float AmbientTempC,
        float SandstormIntensity,
        bool bIsNight);

    /** Computes FFT Ocean SSS & dinghy buoyancy pitch/roll for Chapter 3 coastal & open-sea scenes. */
    UFUNCTION(BlueprintPure, Category = "Fidelity|Ocean")
    static FFFTOceanState ComputeFFTOceanState(
        ECorridorBiome Biome,
        float ElapsedTimeSeconds,
        float BoatWaterFill01);

    /** Pushes FCharacterWeatheringParams into MPC_CharacterWeathering at runtime. */
    UFUNCTION(BlueprintCallable, Category = "Fidelity|Materials")
    void ApplyCharacterWeatheringToMPC(const FCharacterWeatheringParams& Params);
};
