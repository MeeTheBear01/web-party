#pragma once

#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "FishingLineComponent.generated.h"

/**
 * Tracks fishing line tension, snap threshold, and bobber world position.
 */
UCLASS(ClassGroup=(Fishing), meta=(BlueprintSpawnableComponent))
class FISHINGSPLITSCREEN_API UFishingLineComponent : public UActorComponent
{
    GENERATED_BODY()

public:
    UPROPERTY(BlueprintReadOnly, Category = "Fishing|Line")
    float Tension = 0.0f;

    UPROPERTY(BlueprintReadOnly, Category = "Fishing|Line")
    bool bLineCast = false;

    UPROPERTY(BlueprintReadOnly, Category = "Fishing|Line")
    FVector BobberLocation = FVector::ZeroVector;

    void CastTo(const FVector& TargetLocation);
    void AddTension(float Delta);
    void ResetLine();
    bool IsSnapped() const { return Tension >= 1.0f; }
};
