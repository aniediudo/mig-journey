#include "Project47VisualFidelity.h"
#include "Kismet/KismetMaterialLibrary.h"
#include "Materials/MaterialParameterCollection.h"

FCharacterWeatheringParams UProject47VisualFidelitySubsystem::ComputeCharacterWeathering(
    const FPhysiologyState& Physiology,
    ECorridorBiome Biome,
    float SandstormIntensity,
    float VehicleSpeedKmh,
    float SeaWaterLevel01)
{
    FCharacterWeatheringParams Out;

    // 1. Sweat (Roughness): Thermal stress lowers skin roughness from 0.58 (dry) to 0.16 (drenched)
    const float HeatNorm = FMath::Clamp((Physiology.ThermalStress - 10.0f) / 85.0f, 0.0f, 1.0f);
    Out.SweatIntensity = HeatNorm;
    Out.SweatRoughness = FMath::Lerp(0.58f, 0.16f, HeatNorm);

    // 2. Sahara Dust (World-Aligned Z-Mask): accumulates on shoulders, headwrap & boots
    const bool bDesertBiome =
        Biome == ECorridorBiome::SaharaOpenDunes ||
        Biome == ECorridorBiome::MilitaryCheckpoint ||
        Biome == ECorridorBiome::SahelUrbanHub;
    const float BaseDust = bDesertBiome ? 0.32f : (Biome == ECorridorBiome::LibyanTownHub ? 0.22f : 0.05f);
    Out.SaharaDustZMask = FMath::Clamp(BaseDust + SandstormIntensity * 0.68f, 0.0f, 1.0f);

    // 3. Sea Wetness: Mediterranean spray & bailing saturation overrides dry dust
    if (Biome == ECorridorBiome::MediterraneanSea)
    {
        Out.SeaWetness = FMath::Clamp(0.45f + SeaWaterLevel01 * 0.55f, 0.0f, 1.0f);
        Out.SaharaDustZMask *= (1.0f - Out.SeaWetness * 0.85f);
        Out.SweatRoughness = FMath::Min(Out.SweatRoughness, FMath::Lerp(0.26f, 0.12f, Out.SeaWetness));
    }

    // 4. Chaos Cloth wind turbulence alpha driven by 160 km/h Tundra slipstream or sandstorm gusts
    const float SpeedAlpha = FMath::Clamp(VehicleSpeedKmh / 160.0f, 0.0f, 1.0f);
    Out.ClothWindAlpha = FMath::Clamp(FMath::Max(SpeedAlpha, SandstormIntensity * 0.92f) + 0.08f, 0.0f, 1.0f);

    return Out;
}

EMotionMatchingLocomotionTag UProject47VisualFidelitySubsystem::SelectMotionMatchingTag(
    const FPhysiologyState& Physiology,
    bool bInVehicle,
    bool bCrouching,
    bool bProne,
    bool bSprinting,
    bool bCarryingGarriSack)
{
    if (bInVehicle)
    {
        return EMotionMatchingLocomotionTag::BracedVehicle;
    }
    if (bProne)
    {
        return EMotionMatchingLocomotionTag::ProneDune;
    }
    if (bCrouching)
    {
        return EMotionMatchingLocomotionTag::CrouchStealth;
    }
    if (bSprinting && Physiology.Stamina > 12.0f)
    {
        return EMotionMatchingLocomotionTag::SprintDesperate;
    }
    if (bCarryingGarriSack || Physiology.Hydration < 45.0f)
    {
        return EMotionMatchingLocomotionTag::WalkWeighted;
    }
    return EMotionMatchingLocomotionTag::IdleExhausted;
}

FBiomeAtmosphereProfile UProject47VisualFidelitySubsystem::ComputeAtmosphereProfile(
    ECorridorBiome Biome,
    float AmbientTempC,
    float SandstormIntensity,
    bool bIsNight)
{
    FBiomeAtmosphereProfile Profile;
    const float Storm = FMath::Clamp(SandstormIntensity, 0.0f, 1.0f);

    if (Biome == ECorridorBiome::MediterraneanSea)
    {
        Profile.FogInscatteringColor = FLinearColor(0.03f, 0.07f, 0.13f, 1.0f);
        Profile.VolumetricFogExtinctionScale = 0.55f;
        Profile.SkyMieScatteringScale = 0.003f;
        Profile.SkyMieAnisotropy = 0.78f;
        Profile.HeatHazeDistortion = 0.0f;
        return Profile;
    }

    const FLinearColor DayOchre(0.84f, 0.65f, 0.42f, 1.0f);
    const FLinearColor NightSlate(0.06f, 0.08f, 0.12f, 1.0f);
    const FLinearColor StormOchre(0.76f, 0.50f, 0.24f, 1.0f);

    const FLinearColor BaseCol = bIsNight ? NightSlate : DayOchre;
    Profile.FogInscatteringColor = FMath::Lerp(BaseCol, StormOchre, Storm * 0.88f);
    Profile.VolumetricFogExtinctionScale = (bIsNight ? 0.35f : 0.42f) + Storm * 2.4f;
    Profile.SkyMieScatteringScale = 0.0035f + Storm * 0.022f;
    Profile.SkyMieAnisotropy = FMath::Lerp(0.82f, 0.92f, Storm);
    Profile.HeatHazeDistortion = bIsNight ? 0.0f : FMath::Clamp((AmbientTempC - 34.0f) / 16.0f, 0.0f, 1.0f);

    return Profile;
}

FFFTOceanState UProject47VisualFidelitySubsystem::ComputeFFTOceanState(
    ECorridorBiome Biome,
    float ElapsedTimeSeconds,
    float BoatWaterFill01)
{
    FFFTOceanState Ocean;
    Ocean.bOceanActive = (Biome == ECorridorBiome::MediterraneanSea);
    if (!Ocean.bOceanActive)
    {
        return Ocean;
    }

    Ocean.SignificantWaveHeightMeters = 1.45f + BoatWaterFill01 * 0.85f;
    Ocean.Choppiness = 0.68f + BoatWaterFill01 * 0.24f;
    Ocean.SubsurfaceScatteringIntensity = 0.52f;
    Ocean.DinghyBuoyancyPitchDeg = FMath::Sin(ElapsedTimeSeconds * 1.85f) * (5.5f + BoatWaterFill01 * 4.0f);
    Ocean.DinghyBuoyancyRollDeg = FMath::Cos(ElapsedTimeSeconds * 1.35f) * (7.0f + BoatWaterFill01 * 5.0f);
    return Ocean;
}

void UProject47VisualFidelitySubsystem::ApplyCharacterWeatheringToMPC(const FCharacterWeatheringParams& Params)
{
    if (!CharacterWeatheringMPC || !GetWorld())
    {
        return;
    }

    UKismetMaterialLibrary::SetScalarParameterValue(GetWorld(), CharacterWeatheringMPC, FName("SweatRoughness"), Params.SweatRoughness);
    UKismetMaterialLibrary::SetScalarParameterValue(GetWorld(), CharacterWeatheringMPC, FName("SweatIntensity"), Params.SweatIntensity);
    UKismetMaterialLibrary::SetScalarParameterValue(GetWorld(), CharacterWeatheringMPC, FName("SaharaDustZMask"), Params.SaharaDustZMask);
    UKismetMaterialLibrary::SetScalarParameterValue(GetWorld(), CharacterWeatheringMPC, FName("SeaWetness"), Params.SeaWetness);
    UKismetMaterialLibrary::SetScalarParameterValue(GetWorld(), CharacterWeatheringMPC, FName("ClothWindAlpha"), Params.ClothWindAlpha);
}
