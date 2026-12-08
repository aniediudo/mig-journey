#pragma once
// Project "47 Days" — Unreal Engine 5 / C++ DataTable & Simulation Core Structs
// Auto-aligned with TypeScript SimCore (src/sim/types.ts) and docs/architecture.md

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
};
