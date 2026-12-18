#include "World/FishManager.h"
#include "World/FishCharacter.h"
#include "World/FishAIComponent.h"
#include "Engine/World.h"

AFishManager::AFishManager()
{
    PrimaryActorTick.bCanEverTick = false;
    FishClass = AFishCharacter::StaticClass();
}

void AFishManager::BeginPlay()
{
    Super::BeginPlay();
    TargetSchoolSize = 8;
    SpawnInitialSchool();
}

void AFishManager::SpawnInitialSchool()
{
    UWorld* World = GetWorld();
    if (!World || !FishClass)
    {
        return;
    }

    const FVector Origin = GetActorLocation();
    for (int32 Index = ActiveFish.Num(); Index < TargetSchoolSize; ++Index)
    {
        const float Angle = FMath::FRandRange(0.0f, TWO_PI);
        const float Dist = FMath::FRandRange(250.0f, LakeRadius);
        const FVector SpawnLoc(
            Origin.X + FMath::Cos(Angle) * Dist,
            Origin.Y + FMath::Sin(Angle) * Dist,
            Origin.Z - FMath::FRandRange(40.0f, 180.0f)
        );

        FActorSpawnParameters Params;
        Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
        if (AFishCharacter* Fish = World->SpawnActor<AFishCharacter>(FishClass, SpawnLoc, FRotator::ZeroRotator, Params))
        {
            Fish->Species = static_cast<EFishSpecies>(Index % 8);
            if (Fish->FishAI)
            {
                Fish->FishAI->SetPatrolCenter(FVector(Origin.X, Origin.Y, SpawnLoc.Z), FMath::FRandRange(300.0f, 900.0f));
            }
            ActiveFish.Add(Fish);
        }
    }
}
