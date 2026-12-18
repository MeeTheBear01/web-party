#pragma once

#include "CoreMinimal.h"
#include "FishingTypes.generated.h"

UENUM(BlueprintType)
enum class EFishingState : uint8
{
    IDLE,
    CASTING,
    WAITING,
    BITE,
    FIGHTING,
    CATCHING,
    SUCCESS
};

UENUM(BlueprintType)
enum class EFishSpecies : uint8
{
    Anchovy,
    Clownfish,
    Angelfish,
    Koi,
    Mackerel,
    BlueTang,
    Salmon,
    Tuna
};

USTRUCT(BlueprintType)
struct FCaughtFishRecord
{
    GENERATED_BODY()

    UPROPERTY(BlueprintReadOnly, Category = "Fishing")
    EFishSpecies Species = EFishSpecies::Anchovy;

    UPROPERTY(BlueprintReadOnly, Category = "Fishing")
    FText DisplayName;

    UPROPERTY(BlueprintReadOnly, Category = "Fishing")
    float WeightKg = 0.0f;

    UPROPERTY(BlueprintReadOnly, Category = "Fishing")
    float CaughtAtWorldSeconds = 0.0f;
};
