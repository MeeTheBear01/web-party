#pragma once

#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "FishAIComponent.generated.h"

/**
 * Shared lake fish AI component handling patrol swimming and bobber approach.
 */
UCLASS(ClassGroup=(Fishing), meta=(BlueprintSpawnableComponent))
class FISHINGSPLITSCREEN_API UFishAIComponent : public UActorComponent
{
    GENERATED_BODY()

public:
    UFishAIComponent();

    virtual void TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction) override;

    void SetPatrolCenter(const FVector& Center, float Radius);
    void AttractToBobber(const FVector& BobberWorldPos);
    void ClearAttraction();

protected:
    UPROPERTY(EditAnywhere, Category = "FishAI")
    float SwimSpeed = 140.0f;

private:
    FVector PatrolCenter = FVector::ZeroVector;
    float PatrolRadius = 900.0f;
    float OrbitAngle = 0.0f;
    bool bAttractedToBobber = false;
    FVector TargetBobberPos = FVector::ZeroVector;
};
