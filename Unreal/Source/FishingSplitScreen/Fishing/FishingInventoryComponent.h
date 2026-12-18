#pragma once

#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "Fishing/FishingTypes.h"
#include "FishingInventoryComponent.generated.h"

/**
 * Stores each player's caught fish inventory independently.
 */
UCLASS(ClassGroup=(Fishing), meta=(BlueprintSpawnableComponent))
class FISHINGSPLITSCREEN_API UFishingInventoryComponent : public UActorComponent
{
    GENERATED_BODY()

public:
    UFUNCTION(BlueprintCallable, Category = "Fishing|Inventory")
    void AddCatch(const FCaughtFishRecord& Record);

    UFUNCTION(BlueprintPure, Category = "Fishing|Inventory")
    const TArray<FCaughtFishRecord>& GetCaughtFish() const { return CaughtFish; }

    UFUNCTION(BlueprintPure, Category = "Fishing|Inventory")
    float GetTotalWeightKg() const;

    UFUNCTION(BlueprintPure, Category = "Fishing|Inventory")
    int32 GetTotalCount() const { return CaughtFish.Num(); }

private:
    UPROPERTY(VisibleAnywhere, Category = "Fishing|Inventory")
    TArray<FCaughtFishRecord> CaughtFish;
};
