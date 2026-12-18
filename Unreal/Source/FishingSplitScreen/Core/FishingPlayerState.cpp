#include "Core/FishingPlayerState.h"

void AFishingPlayerState::RecordCatch(float WeightKg)
{
    TotalWeightKg += FMath::Max(0.0f, WeightKg);
    ++CatchCount;
    ++CurrentStreak;
}

void AFishingPlayerState::RecordMiss()
{
    CurrentStreak = 0;
}
