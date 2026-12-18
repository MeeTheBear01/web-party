#include "World/FishAIComponent.h"
#include "GameFramework/Actor.h"

UFishAIComponent::UFishAIComponent()
{
    PrimaryComponentTick.bCanEverTick = true;
    PrimaryComponentTick.TickInterval = 0.033f;
}

void UFishAIComponent::TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction)
{
    Super::TickComponent(DeltaTime, TickType, ThisTickFunction);

    AActor* Owner = GetOwner();
    if (!Owner)
    {
        return;
    }

    if (bAttractedToBobber)
    {
        const FVector Current = Owner->GetActorLocation();
        const FVector Next = FMath::VInterpConstantTo(Current, TargetBobberPos, DeltaTime, SwimSpeed * 1.4f);
        const FVector Dir = (Next - Current).GetSafeNormal();
        Owner->SetActorLocation(Next);
        if (!Dir.IsNearlyZero())
        {
            Owner->SetActorRotation(Dir.Rotation());
        }
        return;
    }

    OrbitAngle += (SwimSpeed / FMath::Max(100.0f, PatrolRadius)) * DeltaTime;
    const FVector Desired(
        PatrolCenter.X + FMath::Cos(OrbitAngle) * PatrolRadius,
        PatrolCenter.Y + FMath::Sin(OrbitAngle) * PatrolRadius,
        PatrolCenter.Z
    );
    const FVector Current = Owner->GetActorLocation();
    const FVector Dir = (Desired - Current).GetSafeNormal();
    Owner->SetActorLocation(Desired);
    if (!Dir.IsNearlyZero())
    {
        Owner->SetActorRotation(Dir.Rotation());
    }
}

void UFishAIComponent::SetPatrolCenter(const FVector& Center, float Radius)
{
    PatrolCenter = Center;
    PatrolRadius = FMath::Max(150.0f, Radius);
    OrbitAngle = FMath::FRandRange(0.0f, TWO_PI);
}

void UFishAIComponent::AttractToBobber(const FVector& BobberWorldPos)
{
    bAttractedToBobber = true;
    TargetBobberPos = BobberWorldPos;
}

void UFishAIComponent::ClearAttraction()
{
    bAttractedToBobber = false;
}
