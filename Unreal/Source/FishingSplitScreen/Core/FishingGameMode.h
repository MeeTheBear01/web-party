#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "FishingGameMode.generated.h"

class APlayerStart;

/**
 * Spawns two independent local players on opposite sides of the shared lake pier
 * with distinct colors/tags so vertical split-screen can be verified immediately.
 */
UCLASS()
class FISHINGSPLITSCREEN_API AFishingGameMode : public AGameModeBase
{
    GENERATED_BODY()

public:
    AFishingGameMode();

    virtual void InitGame(const FString& MapName, const FString& Options, FString& ErrorMessage) override;
    virtual void StartPlay() override;
    virtual void Tick(float DeltaTime) override;
    virtual AActor* ChoosePlayerStart_Implementation(AController* Player) override;

private:
    struct FFloatingPropEntry
    {
        TWeakObjectPtr<AActor> Actor;
        float BaseZOffset = 0.0f;
        float TiltScale = 1.0f;
    };
    TArray<FFloatingPropEntry> FloatingProps;
};
