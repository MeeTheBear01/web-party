#pragma once

#include "CoreMinimal.h"
#include "GameFramework/PlayerState.h"
#include "FishingPlayerState.generated.h"

/**
 * Per-player score and catch summary preserved independently for Player 1 and Player 2.
 */
UCLASS()
class FISHINGSPLITSCREEN_API AFishingPlayerState : public APlayerState
{
    GENERATED_BODY()

public:
    UPROPERTY(BlueprintReadOnly, Category = "Fishing|Stats")
    float TotalWeightKg = 0.0f;

    UPROPERTY(BlueprintReadOnly, Category = "Fishing|Stats")
    int32 CatchCount = 0;

    UPROPERTY(BlueprintReadOnly, Category = "Fishing|Stats")
    int32 CurrentStreak = 0;

    UFUNCTION(BlueprintCallable, Category = "Fishing|Stats")
    void RecordCatch(float WeightKg);

    UFUNCTION(BlueprintCallable, Category = "Fishing|Stats")
    void RecordMiss();
};
