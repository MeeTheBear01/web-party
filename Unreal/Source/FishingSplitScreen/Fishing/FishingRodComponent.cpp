#include "Fishing/FishingRodComponent.h"

void UFishingRodComponent::SetBendRatio(float NewBendRatio)
{
    CurrentBendRatio = FMath::Clamp(NewBendRatio, 0.0f, 1.0f);
}
