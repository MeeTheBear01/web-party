#include "Fishing/FishingInventoryComponent.h"

void UFishingInventoryComponent::AddCatch(const FCaughtFishRecord& Record)
{
    CaughtFish.Add(Record);
}

float UFishingInventoryComponent::GetTotalWeightKg() const
{
    float Sum = 0.0f;
    for (const FCaughtFishRecord& Entry : CaughtFish)
    {
        Sum += Entry.WeightKg;
    }
    return Sum;
}
