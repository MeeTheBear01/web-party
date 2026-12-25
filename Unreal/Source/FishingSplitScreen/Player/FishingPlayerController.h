#pragma once

#include "CoreMinimal.h"
#include "GameFramework/PlayerController.h"
#include "InputActionValue.h"
#include "FishingPlayerController.generated.h"

class UInputAction;
class UInputMappingContext;
class AFishingCharacter;

USTRUCT(BlueprintType)
struct FFishingGamepadBridgeInput
{
    GENERATED_BODY()

    UPROPERTY(BlueprintReadWrite, Category = "Input")
    float MoveX = 0.0f;

    UPROPERTY(BlueprintReadWrite, Category = "Input")
    float MoveY = 0.0f;

    UPROPERTY(BlueprintReadWrite, Category = "Input")
    float LookX = 0.0f;

    UPROPERTY(BlueprintReadWrite, Category = "Input")
    float LookY = 0.0f;

    UPROPERTY(BlueprintReadWrite, Category = "Input")
    bool bCast = false;

    UPROPERTY(BlueprintReadWrite, Category = "Input")
    bool bCancel = false;

    UPROPERTY(BlueprintReadWrite, Category = "Input")
    bool bHook = false;

    UPROPERTY(BlueprintReadWrite, Category = "Input")
    bool bToggleCamera = false;

    UPROPERTY(BlueprintReadWrite, Category = "Input")
    float Reel = 0.0f;

    UPROPERTY(BlueprintReadWrite, Category = "Input")
    float Tension = 0.0f;
};

/**
 * Per-player controller binding Enhanced Input (IMC_Player1 / IMC_Player2)
 * and accepting explicit playerId-tagged Pixel Streaming Gamepad Bridge packets.
 */
UCLASS()
class FISHINGSPLITSCREEN_API AFishingPlayerController : public APlayerController
{
    GENERATED_BODY()

public:
    AFishingPlayerController();

    virtual void BeginPlay() override;
    virtual void SetupInputComponent() override;
    virtual void PlayerTick(float DeltaTime) override;

    /** Applies a browser GamepadBridgePacket exclusively to this controller's pawn. */
    UFUNCTION(BlueprintCallable, Category = "PixelStreaming|Input")
    void ApplyGamepadBridgeInput(const FFishingGamepadBridgeInput& Input);

    UFUNCTION(BlueprintPure, Category = "LocalMultiplayer")
    int32 GetLocalPlayerIndex() const;

protected:
    UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Input|Contexts")
    TObjectPtr<UInputMappingContext> IMC_Player1;

    UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Input|Contexts")
    TObjectPtr<UInputMappingContext> IMC_Player2;

    UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Input|Actions")
    TObjectPtr<UInputAction> IA_Move;

    UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Input|Actions")
    TObjectPtr<UInputAction> IA_Look;

    UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Input|Actions")
    TObjectPtr<UInputAction> IA_Cast;

    UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Input|Actions")
    TObjectPtr<UInputAction> IA_Reel;

    UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Input|Actions")
    TObjectPtr<UInputAction> IA_Hook;

    UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Input|Actions")
    TObjectPtr<UInputAction> IA_Interact;

    UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Input|Actions")
    TObjectPtr<UInputAction> IA_ToggleCamera;

    UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Input|Actions")
    TObjectPtr<UInputAction> IA_Cancel;

private:
    void HandleMove(const FInputActionValue& Value);
    void HandleLook(const FInputActionValue& Value);
    void HandleCast(const FInputActionValue& Value);
    void HandleReel(const FInputActionValue& Value);
    void HandleHook(const FInputActionValue& Value);
    void HandleInteract(const FInputActionValue& Value);
    void HandleToggleCamera(const FInputActionValue& Value);
    void HandleCancel(const FInputActionValue& Value);

    AFishingCharacter* GetFishingCharacter() const;

    bool bPrevCast = false;
    bool bPrevCancel = false;
    bool bPrevHook = false;
    bool bPrevToggleCamera = false;
    bool bPrevP1MoveActive = false;
    bool bPrevP2MoveActive = false;
};
