#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "Fishing/FishingTypes.h"
#include "FishCharacter.generated.h"

class UFishAIComponent;
class UStaticMeshComponent;

/**
 * Shared-world fish actor driven by UFishAIComponent.
 */
UCLASS()
class FISHINGSPLITSCREEN_API AFishCharacter : public AActor
{
    GENERATED_BODY()

public:
    AFishCharacter();

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Fish")
    EFishSpecies Species = EFishSpecies::Anchovy;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Fish")
    TObjectPtr<UStaticMeshComponent> FishMesh;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Fish")
    TObjectPtr<UFishAIComponent> FishAI;
};
