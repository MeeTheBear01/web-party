#include "Fishing/FishingLineComponent.h"

void UFishingLineComponent::CastTo(const FVector& TargetLocation)
{
    BobberLocation = TargetLocation;
    bLineCast = true;
    Tension = 0.0f;
}

void UFishingLineComponent::AddTension(float Delta)
{
    Tension = FMath::Clamp(Tension + Delta, 0.0f, 1.0f);
}

void UFishingLineComponent::ResetLine()
{
    bLineCast = false;
    Tension = 0.0f;
    BobberLocation = FVector::ZeroVector;
}
