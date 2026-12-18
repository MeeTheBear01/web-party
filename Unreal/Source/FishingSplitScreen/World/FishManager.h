#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "FishManager.generated.h"

class AFishCharacter;

/**
 * Single shared lake fish population & spawn manager for both local players.
 */
UCLASS()
class FISHINGSPLITSCREEN_API AFishManager : public AActor
{
    GENERATED_BODY()

public:
    AFishManager();

    virtual void BeginPlay() override;

    UFUNCTION(BlueprintCallable, Category = "FishManager")
    void SpawnInitialSchool();

protected:
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "FishManager")
    TSubclassOf<AFishCharacter> FishClass;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "FishManager")
    int32 TargetSchoolSize = 8;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "FishManager")
    float LakeRadius = 1800.0f;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "FishManager")
    TArray<TObjectPtr<AFishCharacter>> ActiveFish;
};
