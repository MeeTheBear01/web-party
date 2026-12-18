#pragma once

#include "CoreMinimal.h"
#include "Engine/GameInstance.h"
#include "FishingGameInstance.generated.h"

class AFishingPlayerController;

/**
 * Coordinates local 2-player vertical split-screen initialization and
 * Pixel Streaming 2 custom gamepad bridge routing without duplicating LocalPlayers.
 */
UCLASS()
class FISHINGSPLITSCREEN_API UFishingGameInstance : public UGameInstance
{
    GENERATED_BODY()

public:
    virtual void Init() override;
    virtual void Shutdown() override;

    /** Ensures exactly two local players (LocalPlayer 0 and LocalPlayer 1) exist without duplication. */
    UFUNCTION(BlueprintCallable, Category = "LocalMultiplayer")
    void EnsureTwoLocalPlayers();

    /** Routes a JSON GamepadBridgePacket from Pixel Streaming 2 emitUIInteraction to the target LocalPlayer. */
    UFUNCTION(BlueprintCallable, Category = "PixelStreaming|Input")
    void HandlePixelStreamingUIInteraction(const FString& JsonDescriptor);

    /** Returns the PlayerController for LocalPlayer index 0 or 1, if spawned. */
    UFUNCTION(BlueprintPure, Category = "LocalMultiplayer")
    AFishingPlayerController* GetFishingPlayerController(int32 PlayerIndex) const;

protected:
    static constexpr int32 RequiredLocalPlayers = 2;

private:
    void OnPostLoadMapWithWorld(UWorld* LoadedWorld);
    void BindPixelStreamingInput();
    FDelegateHandle PostLoadMapHandle;
    bool bPixelStreamingInputBound = false;
};
