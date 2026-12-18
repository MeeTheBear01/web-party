#include "World/FishCharacter.h"
#include "World/FishAIComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "UObject/ConstructorHelpers.h"

AFishCharacter::AFishCharacter()
{
    PrimaryActorTick.bCanEverTick = false;

    FishMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("FishMesh"));
    RootComponent = FishMesh;
    FishMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    FishMesh->SetCastShadow(false);
    FishMesh->SetRelativeScale3D(FVector(1.5f, 1.5f, 1.5f));

    static ConstructorHelpers::FObjectFinder<UStaticMesh> TropicalFinder(
        TEXT("/Game/Models/Fish/Tropical/fish_tropical/StaticMeshes/fish_tropical.fish_tropical")
    );
    if (TropicalFinder.Succeeded())
    {
        FishMesh->SetStaticMesh(TropicalFinder.Object);
    }

    FishAI = CreateDefaultSubobject<UFishAIComponent>(TEXT("FishAI"));
}
