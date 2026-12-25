#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "FishingCharacter.generated.h"

class USpringArmComponent;
class UCameraComponent;
class UFishingComponent;
class UFishingRodComponent;
class UFishingLineComponent;
class UFishingInventoryComponent;

UENUM(BlueprintType)
enum class EFishingCameraMode : uint8
{
    ThirdPerson,
    FirstPerson
};

/**
 * Independent player character with First-Person / Third-Person camera switching
 * and modular fishing components.
 */
UCLASS()
class FISHINGSPLITSCREEN_API AFishingCharacter : public ACharacter
{
    GENERATED_BODY()

public:
    AFishingCharacter();

    virtual void Tick(float DeltaTime) override;
    virtual void PossessedBy(AController* NewController) override;

    void ApplyMoveInput(const FVector2D& MoveAxis);
    void ApplyLookInput(const FVector2D& LookAxis);
    void SetContinuousBridgeInput(const FVector2D& MoveAxis, const FVector2D& LookAxis);

    UFUNCTION(BlueprintCallable, Category = "Camera")
    void ToggleCameraMode();

    UFUNCTION(BlueprintCallable, Category = "Camera")
    void SetCameraMode(EFishingCameraMode NewMode);

    UFUNCTION(BlueprintPure, Category = "Camera")
    EFishingCameraMode GetCameraMode() const { return CameraMode; }

    UFUNCTION(BlueprintPure, Category = "Fishing")
    UFishingComponent* GetFishingComponent() const { return FishingComponent; }

    static float SampleGerstnerWaveZ(const FVector2D& WorldXY, float TimeSec);

    UFUNCTION(BlueprintPure, Category = "Fishing")
    FVector GetRodTipWorldLocation() const;
    FVector GetBobberWorldLocation() const;

    UFishingRodComponent* GetRodComponent() const { return RodComponent; }
    UFishingLineComponent* GetLineComponent() const { return LineComponent; }
    UFishingInventoryComponent* GetInventoryComponent() const { return InventoryComponent; }

protected:
    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Camera")
    TObjectPtr<USpringArmComponent> CameraBoom;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Camera")
    TObjectPtr<UCameraComponent> FollowCamera;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Camera")
    float ThirdPersonArmLength = 420.0f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Camera")
    float FirstPersonArmLength = 0.0f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Camera")
    float CameraBlendSpeed = 10.0f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Camera")
    float LookSensitivity = 1.6f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Camera")
    EFishingCameraMode CameraMode = EFishingCameraMode::ThirdPerson;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Fishing")
    TObjectPtr<UFishingComponent> FishingComponent;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Fishing")
    TObjectPtr<UFishingRodComponent> RodComponent;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Fishing")
    TObjectPtr<UFishingLineComponent> LineComponent;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Fishing")
    TObjectPtr<UFishingInventoryComponent> InventoryComponent;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Visual")
    TObjectPtr<class UStaticMeshComponent> RodMesh;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Visual")
    TObjectPtr<class UStaticMeshComponent> BobberMesh;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Visual")
    TObjectPtr<class UStaticMeshComponent> BoatHullMesh;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Visual")
    TObjectPtr<class UStaticMeshComponent> BoatBowMesh;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Visual")
    TObjectPtr<class UStaticMeshComponent> BoatLeftRail;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Visual")
    TObjectPtr<class UStaticMeshComponent> BoatRightRail;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Visual")
    TObjectPtr<class UStaticMeshComponent> BoatConsoleMesh;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Visual")
    TObjectPtr<class UStaticMeshComponent> BoatTrimMesh;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Visual")
    TObjectPtr<class UStaticMeshComponent> BoatMastMesh;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Visual")
    TObjectPtr<class UStaticMeshComponent> BoatFlagMesh;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Visual")
    TObjectPtr<class UStaticMeshComponent> BodyVisual;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Visual")
    TObjectPtr<class UStaticMeshComponent> HeadVisual;

private:
    FVector2D TargetMoveAxis = FVector2D::ZeroVector;
    FVector2D SmoothedMoveAxis = FVector2D::ZeroVector;
    FVector2D TargetLookAxis = FVector2D::ZeroVector;
    float LastInputTimeSeconds = -1000.0f;
    float CurrentSteerRate = 0.0f;

    float TargetArmLength = 420.0f;
    FVector ThirdPersonSocketOffset = FVector(0.0f, 0.0f, 55.0f);
    FVector FirstPersonSocketOffset = FVector(65.0f, 0.0f, 110.0f);
    FVector SafeDeckLocation = FVector(-400.0f, 0.0f, 160.0f);
    bool bHasSafeDeckLocation = false;

    // Cinematic fishing camera state + skeletal animations
    FVector FishingSocketOffset = FVector(65.0f, 0.0f, 55.0f);
    float FishingArmLength = 520.0f;
    bool bWasInFishingCamera = false;
    uint8 LastAnimState = 255;
    int32 LastPullActionSeen = 0;
    float PullKickAmount = 0.0f;

    UPROPERTY()
    TObjectPtr<class UAnimSequence> AnimIdle;
    UPROPERTY()
    TObjectPtr<class UAnimSequence> AnimCast;
    UPROPERTY()
    TObjectPtr<class UAnimSequence> AnimFishIdle;
    UPROPERTY()
    TObjectPtr<class UAnimSequence> AnimBite;
    UPROPERTY()
    TObjectPtr<class UAnimSequence> AnimReel;
    UPROPERTY()
    TObjectPtr<class UAnimSequence> AnimCatch;
    UPROPERTY()
    TObjectPtr<class UAnimSequence> AnimCelebrate;

    void UpdateFishingAnimationAndCamera(float DeltaTime);
};
