#include "Player/FishingPlayerController.h"
#include "Player/FishingCharacter.h"
#include "Fishing/FishingComponent.h"
#include "EnhancedInputComponent.h"
#include "EnhancedInputSubsystems.h"
#include "Engine/LocalPlayer.h"

AFishingPlayerController::AFishingPlayerController()
{
    bShowMouseCursor = false;
}

void AFishingPlayerController::BeginPlay()
{
    Super::BeginPlay();

    FRotator StartRot = GetControlRotation();
    StartRot.Pitch = -14.0f;
    SetControlRotation(StartRot);

    if (ULocalPlayer* LP = GetLocalPlayer())
    {
        if (UEnhancedInputLocalPlayerSubsystem* Subsystem = LP->GetSubsystem<UEnhancedInputLocalPlayerSubsystem>())
        {
            UInputMappingContext* ContextToApply = (GetLocalPlayerIndex() == 0) ? IMC_Player1.Get() : IMC_Player2.Get();
            if (ContextToApply)
            {
                Subsystem->ClearAllMappings();
                Subsystem->AddMappingContext(ContextToApply, 0);
            }
        }
    }
}

void AFishingPlayerController::SetupInputComponent()
{
    Super::SetupInputComponent();

    UEnhancedInputComponent* EnhancedInput = Cast<UEnhancedInputComponent>(InputComponent);
    if (!EnhancedInput)
    {
        return;
    }

    if (IA_Move)
    {
        EnhancedInput->BindAction(IA_Move, ETriggerEvent::Triggered, this, &AFishingPlayerController::HandleMove);
    }
    if (IA_Look)
    {
        EnhancedInput->BindAction(IA_Look, ETriggerEvent::Triggered, this, &AFishingPlayerController::HandleLook);
    }
    if (IA_Cast)
    {
        EnhancedInput->BindAction(IA_Cast, ETriggerEvent::Started, this, &AFishingPlayerController::HandleCast);
    }
    if (IA_Reel)
    {
        EnhancedInput->BindAction(IA_Reel, ETriggerEvent::Triggered, this, &AFishingPlayerController::HandleReel);
    }
    if (IA_Hook)
    {
        EnhancedInput->BindAction(IA_Hook, ETriggerEvent::Started, this, &AFishingPlayerController::HandleHook);
    }
    if (IA_Interact)
    {
        EnhancedInput->BindAction(IA_Interact, ETriggerEvent::Started, this, &AFishingPlayerController::HandleInteract);
    }
    if (IA_ToggleCamera)
    {
        EnhancedInput->BindAction(IA_ToggleCamera, ETriggerEvent::Started, this, &AFishingPlayerController::HandleToggleCamera);
    }
    if (IA_Cancel)
    {
        EnhancedInput->BindAction(IA_Cancel, ETriggerEvent::Started, this, &AFishingPlayerController::HandleCancel);
    }
}

int32 AFishingPlayerController::GetLocalPlayerIndex() const
{
    if (const ULocalPlayer* LP = GetLocalPlayer())
    {
        return LP->GetControllerId();
    }
    return 0;
}

AFishingCharacter* AFishingPlayerController::GetFishingCharacter() const
{
    return Cast<AFishingCharacter>(GetPawn());
}

void AFishingPlayerController::HandleMove(const FInputActionValue& Value)
{
    if (AFishingCharacter* Char = GetFishingCharacter())
    {
        Char->ApplyMoveInput(Value.Get<FVector2D>());
    }
}

void AFishingPlayerController::HandleLook(const FInputActionValue& Value)
{
    if (AFishingCharacter* Char = GetFishingCharacter())
    {
        Char->ApplyLookInput(Value.Get<FVector2D>());
    }
}

void AFishingPlayerController::HandleCast(const FInputActionValue& Value)
{
    if (AFishingCharacter* Char = GetFishingCharacter())
    {
        if (UFishingComponent* Fishing = Char->GetFishingComponent())
        {
            Fishing->RequestCastOrStrike();
        }
    }
}

void AFishingPlayerController::HandleReel(const FInputActionValue& Value)
{
    if (AFishingCharacter* Char = GetFishingCharacter())
    {
        if (UFishingComponent* Fishing = Char->GetFishingComponent())
        {
            Fishing->ApplyReelInput(Value.Get<float>(), 0.0f);
        }
    }
}

void AFishingPlayerController::HandleHook(const FInputActionValue& Value)
{
    if (AFishingCharacter* Char = GetFishingCharacter())
    {
        if (UFishingComponent* Fishing = Char->GetFishingComponent())
        {
            Fishing->RequestHook();
        }
    }
}

void AFishingPlayerController::HandleInteract(const FInputActionValue& Value)
{
    if (AFishingCharacter* Char = GetFishingCharacter())
    {
        if (UFishingComponent* Fishing = Char->GetFishingComponent())
        {
            Fishing->RequestHook();
        }
    }
}

void AFishingPlayerController::HandleToggleCamera(const FInputActionValue& Value)
{
    if (AFishingCharacter* Char = GetFishingCharacter())
    {
        Char->ToggleCameraMode();
    }
}

void AFishingPlayerController::HandleCancel(const FInputActionValue& Value)
{
    if (AFishingCharacter* Char = GetFishingCharacter())
    {
        if (UFishingComponent* Fishing = Char->GetFishingComponent())
        {
            Fishing->RequestCancel();
        }
    }
}

void AFishingPlayerController::ApplyGamepadBridgeInput(const FFishingGamepadBridgeInput& Input)
{
    AFishingCharacter* Char = GetFishingCharacter();
    if (!Char)
    {
        return;
    }

    Char->SetContinuousBridgeInput(FVector2D(Input.MoveX, -Input.MoveY), FVector2D(Input.LookX, Input.LookY));

    if (UFishingComponent* Fishing = Char->GetFishingComponent())
    {
        if (Input.bCast && !bPrevCast)
        {
            Fishing->RequestCastOrStrike();
        }
        if (Input.bHook && !bPrevHook)
        {
            Fishing->RequestHook();
        }
        if (Input.bCancel && !bPrevCancel)
        {
            Fishing->RequestCancel();
        }
        Fishing->ApplyReelInput(Input.Reel, Input.Tension);
    }

    if (Input.bToggleCamera && !bPrevToggleCamera)
    {
        Char->ToggleCameraMode();
    }

    bPrevCast = Input.bCast;
    bPrevCancel = Input.bCancel;
    bPrevHook = Input.bHook;
    bPrevToggleCamera = Input.bToggleCamera;
}
