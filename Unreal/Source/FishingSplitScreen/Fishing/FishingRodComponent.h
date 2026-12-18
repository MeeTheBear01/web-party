#pragma once

#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "FishingRodComponent.generated.h"

/**
 * Encapsulates rod cast range, bend/flex feedback, and hook strength per player.
 */
UCLASS(ClassGroup=(Fishing), meta=(BlueprintSpawnableComponent))
class FISHINGSPLITSCREEN_API UFishingRodComponent : public UActorComponent
{
    GENERATED_BODY()

public:
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Fishing|Rod")
    float MaxCastDistance = 1400.0f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Fishing|Rod")
    float MinCastDistance = 550.0f;

    UPROPERTY(BlueprintReadOnly, Category = "Fishing|Rod")
    float CurrentBendRatio = 0.0f;

    void SetBendRatio(float NewBendRatio);
};
