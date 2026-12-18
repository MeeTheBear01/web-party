#include "Player/FishingCharacter.h"
#include "Fishing/FishingComponent.h"
#include "Fishing/FishingRodComponent.h"
#include "Fishing/FishingLineComponent.h"
#include "Fishing/FishingInventoryComponent.h"
#include "Camera/CameraComponent.h"
#include "Components/CapsuleComponent.h"
#include "Components/SkeletalMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/LocalPlayer.h"
#include "Engine/SkeletalMesh.h"
#include "Engine/StaticMesh.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/PlayerController.h"
#include "GameFramework/SpringArmComponent.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"
#include "UObject/ConstructorHelpers.h"

AFishingCharacter::AFishingCharacter()
{
    PrimaryActorTick.bCanEverTick = true;

    GetCapsuleComponent()->InitCapsuleSize(42.0f, 96.0f);
    bUseControllerRotationPitch = false;
    bUseControllerRotationYaw = false;
    bUseControllerRotationRoll = false;

    GetCharacterMovement()->bOrientRotationToMovement = false;
    GetCharacterMovement()->RotationRate = FRotator(0.0f, 180.0f, 0.0f);
    GetCharacterMovement()->MaxWalkSpeed = 620.0f;
    GetCharacterMovement()->MaxFlySpeed = 620.0f;
    GetCharacterMovement()->MaxAcceleration = 1200.0f;
    GetCharacterMovement()->BrakingDecelerationFlying = 650.0f;
    GetCharacterMovement()->GravityScale = 0.0f;
    GetCharacterMovement()->DefaultLandMovementMode = MOVE_Flying;
    GetCharacterMovement()->SetMovementMode(MOVE_Flying);

    CameraBoom = CreateDefaultSubobject<USpringArmComponent>(TEXT("CameraBoom"));
    CameraBoom->SetupAttachment(RootComponent);
    CameraBoom->TargetArmLength = ThirdPersonArmLength;
    CameraBoom->SocketOffset = ThirdPersonSocketOffset;
    CameraBoom->bUsePawnControlRotation = true;
    CameraBoom->bDoCollisionTest = false;

    FollowCamera = CreateDefaultSubobject<UCameraComponent>(TEXT("FollowCamera"));
    FollowCamera->SetupAttachment(CameraBoom, USpringArmComponent::SocketName);
    FollowCamera->bUsePawnControlRotation = false;

    FishingComponent = CreateDefaultSubobject<UFishingComponent>(TEXT("FishingComponent"));
    RodComponent = CreateDefaultSubobject<UFishingRodComponent>(TEXT("RodComponent"));
    LineComponent = CreateDefaultSubobject<UFishingLineComponent>(TEXT("LineComponent"));
    InventoryComponent = CreateDefaultSubobject<UFishingInventoryComponent>(TEXT("InventoryComponent"));

    GetMesh()->SetRelativeLocation(FVector(0.0f, 0.0f, -69.0f));
    GetMesh()->SetRelativeRotation(FRotator(0.0f, -90.0f, 0.0f));
    GetMesh()->SetRelativeScale3D(FVector(1.0f, 1.0f, 1.0f));

    static ConstructorHelpers::FObjectFinder<USkeletalMesh> BoyMeshFinder(
        TEXT("/Game/Models/CharacterBoy/character/SkeletalMeshes/character.character")
    );
    if (BoyMeshFinder.Succeeded())
    {
        GetMesh()->SetSkeletalMeshAsset(BoyMeshFinder.Object);
    }

    RodMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("RodMesh"));
    RodMesh->SetupAttachment(RootComponent);
    RodMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    RodMesh->SetRelativeLocation(FVector(55.0f, 22.0f, 35.0f));
    RodMesh->SetRelativeRotation(FRotator(-48.0f, 0.0f, 0.0f));
    RodMesh->SetRelativeScale3D(FVector(0.04f, 0.04f, 1.55f));

    BobberMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("BobberMesh"));
    BobberMesh->SetupAttachment(RootComponent);
    BobberMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    BobberMesh->SetUsingAbsoluteLocation(true);
    BobberMesh->SetRelativeScale3D(FVector(0.24f, 0.24f, 0.24f));
    BobberMesh->SetVisibility(false);

    BoatHullMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("BoatHullMesh"));
    BoatHullMesh->SetupAttachment(RootComponent);
    BoatHullMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    BoatHullMesh->SetRelativeLocation(FVector(25.0f, 0.0f, -84.0f));
    BoatHullMesh->SetRelativeScale3D(FVector(3.2f, 1.75f, 0.30f));

    BoatBowMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("BoatBowMesh"));
    BoatBowMesh->SetupAttachment(BoatHullMesh);
    BoatBowMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    BoatBowMesh->SetRelativeLocation(FVector(55.0f, 0.0f, 35.0f));
    BoatBowMesh->SetRelativeRotation(FRotator(0.0f, 45.0f, 0.0f));
    BoatBowMesh->SetRelativeScale3D(FVector(0.45f, 0.72f, 1.4f));

    BoatLeftRail = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("BoatLeftRail"));
    BoatLeftRail->SetupAttachment(BoatHullMesh);
    BoatLeftRail->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    BoatLeftRail->SetRelativeLocation(FVector(0.0f, -48.0f, 85.0f));
    BoatLeftRail->SetRelativeScale3D(FVector(1.02f, 0.07f, 1.15f));

    BoatRightRail = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("BoatRightRail"));
    BoatRightRail->SetupAttachment(BoatHullMesh);
    BoatRightRail->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    BoatRightRail->SetRelativeLocation(FVector(0.0f, 48.0f, 85.0f));
    BoatRightRail->SetRelativeScale3D(FVector(1.02f, 0.07f, 1.15f));

    BoatConsoleMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("BoatConsoleMesh"));
    BoatConsoleMesh->SetupAttachment(BoatHullMesh);
    BoatConsoleMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    BoatConsoleMesh->SetRelativeLocation(FVector(28.0f, 0.0f, 110.0f));
    BoatConsoleMesh->SetRelativeScale3D(FVector(0.24f, 0.45f, 1.65f));

    BoatTrimMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("BoatTrimMesh"));
    BoatTrimMesh->SetupAttachment(BoatHullMesh);
    BoatTrimMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    BoatTrimMesh->SetRelativeLocation(FVector(-52.0f, 0.0f, 65.0f));
    BoatTrimMesh->SetRelativeScale3D(FVector(0.14f, 0.25f, 1.4f));

    BoatMastMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("BoatMastMesh"));
    BoatMastMesh->SetupAttachment(BoatHullMesh);
    BoatMastMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    BoatMastMesh->SetRelativeLocation(FVector(38.0f, 0.0f, 240.0f));
    BoatMastMesh->SetRelativeScale3D(FVector(0.04f, 0.04f, 3.2f));

    BoatFlagMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("BoatFlagMesh"));
    BoatFlagMesh->SetupAttachment(BoatMastMesh);
    BoatFlagMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    BoatFlagMesh->SetRelativeLocation(FVector(-320.0f, 0.0f, 35.0f));
    BoatFlagMesh->SetRelativeScale3D(FVector(6.5f, 0.35f, 0.22f));

    BodyVisual = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("BodyVisual"));
    BodyVisual->SetupAttachment(RootComponent);
    BodyVisual->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    BodyVisual->SetRelativeLocation(FVector(0.0f, 0.0f, -15.0f));
    BodyVisual->SetRelativeScale3D(FVector(0.55f, 0.55f, 1.05f));

    HeadVisual = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("HeadVisual"));
    HeadVisual->SetupAttachment(BodyVisual);
    HeadVisual->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    HeadVisual->SetRelativeLocation(FVector(0.0f, 0.0f, 75.0f));
    HeadVisual->SetRelativeScale3D(FVector(0.65f, 0.65f, 0.35f));

    static ConstructorHelpers::FObjectFinder<UStaticMesh> CylinderFinder(TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
    if (CylinderFinder.Succeeded())
    {
        RodMesh->SetStaticMesh(CylinderFinder.Object);
        BodyVisual->SetStaticMesh(CylinderFinder.Object);
    }
    static ConstructorHelpers::FObjectFinder<UStaticMesh> SphereFinder(TEXT("/Engine/BasicShapes/Sphere.Sphere"));
    if (SphereFinder.Succeeded())
    {
        BobberMesh->SetStaticMesh(SphereFinder.Object);
        HeadVisual->SetStaticMesh(SphereFinder.Object);
    }
    static ConstructorHelpers::FObjectFinder<UStaticMesh> CubeFinder(TEXT("/Engine/BasicShapes/Cube.Cube"));
    if (CubeFinder.Succeeded())
    {
        BoatHullMesh->SetStaticMesh(CubeFinder.Object);
        BoatBowMesh->SetStaticMesh(CubeFinder.Object);
        BoatLeftRail->SetStaticMesh(CubeFinder.Object);
        BoatRightRail->SetStaticMesh(CubeFinder.Object);
        BoatConsoleMesh->SetStaticMesh(CubeFinder.Object);
        BoatTrimMesh->SetStaticMesh(CubeFinder.Object);
        BoatFlagMesh->SetStaticMesh(CubeFinder.Object);
    }
    if (CylinderFinder.Succeeded())
    {
        BoatMastMesh->SetStaticMesh(CylinderFinder.Object);
    }

    const bool bHasSkeletal = GetMesh()->GetSkeletalMeshAsset() != nullptr;
    BodyVisual->SetVisibility(!bHasSkeletal);
    HeadVisual->SetVisibility(!bHasSkeletal);
}

void AFishingCharacter::PossessedBy(AController* NewController)
{
    Super::PossessedBy(NewController);

    SafeDeckLocation = GetActorLocation();
    bHasSafeDeckLocation = true;

    if (APlayerController* PC = Cast<APlayerController>(NewController))
    {
        PC->SetControlRotation(FRotator(-16.0f, GetActorRotation().Yaw, 0.0f));
        if (const ULocalPlayer* LP = PC->GetLocalPlayer())
        {
            if (UMaterialInterface* BaseMat = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial")))
            {
                const FLinearColor TrimColor = (LP->GetControllerId() == 0)
                    ? FLinearColor(0.88f, 0.16f, 0.16f, 1.0f)
                    : FLinearColor(0.14f, 0.80f, 0.34f, 1.0f);

                auto TintPart = [&](UStaticMeshComponent* Comp, const FLinearColor& Color)
                {
                    if (!Comp) return;
                    if (UMaterialInstanceDynamic* MID = Comp->CreateDynamicMaterialInstance(0, BaseMat))
                    {
                        MID->SetVectorParameterValue(TEXT("BaseColor"), Color);
                    }
                };

                TintPart(BoatHullMesh, FLinearColor(0.42f, 0.24f, 0.11f, 1.0f));     // Teak wood deck
                TintPart(BoatBowMesh, FLinearColor(0.92f, 0.94f, 0.96f, 1.0f));      // White bow
                TintPart(BoatLeftRail, FLinearColor(0.90f, 0.92f, 0.95f, 1.0f));     // White gunwale
                TintPart(BoatRightRail, FLinearColor(0.90f, 0.92f, 0.95f, 1.0f));
                TintPart(BoatConsoleMesh, FLinearColor(0.88f, 0.90f, 0.93f, 1.0f));
                TintPart(BoatMastMesh, FLinearColor(0.32f, 0.18f, 0.08f, 1.0f));     // Wood mast
                TintPart(BoatTrimMesh, TrimColor);                                   // P1 Red / P2 Green motor
                TintPart(BoatFlagMesh, TrimColor);                                   // P1 Red / P2 Green flag
            }
            if (LP->GetControllerId() == 1)
            {
                if (USkeletalMesh* GirlMesh = LoadObject<USkeletalMesh>(
                    nullptr,
                    TEXT("/Game/Models/CharacterGirl/character-girl/SkeletalMeshes/character-girl.character-girl")))
                {
                    GetMesh()->SetSkeletalMeshAsset(GirlMesh);
                    BodyVisual->SetVisibility(false);
                    HeadVisual->SetVisibility(false);
                }
            }
        }
    }
}

float AFishingCharacter::SampleGerstnerWaveZ(const FVector2D& WorldXY, float TimeSec)
{
    // Precomputed to match M_RealOcean (normalize / wavelength / sqrt done once, not per sample).
    static const FVector2D D[4] = {
        FVector2D(0.97014250f, 0.24253563f),
        FVector2D(0.65493054f, 0.75568908f),
        FVector2D(-0.33035042f, 0.94385836f),
        FVector2D(0.85328183f, -0.52145001f)
    };
    static constexpr float A[4] = { 38.0f, 20.0f, 10.0f, 5.0f };
    static constexpr float K[4] = { 0.0024166097f, 0.0048332195f, 0.0101341699f, 0.0224399475f };
    static constexpr float W[4] = { 1.53892090f, 2.17636281f, 3.15142610f, 4.68947210f };

    float Z = 0.0f;
    for (int32 i = 0; i < 4; ++i)
    {
        const float Phase = K[i] * FVector2D::DotProduct(D[i], WorldXY) + W[i] * TimeSec;
        Z += A[i] * FMath::Sin(Phase);
    }
    return Z;
}

void AFishingCharacter::Tick(float DeltaTime)
{
    const float Now = GetWorld() ? GetWorld()->GetTimeSeconds() : 0.0f;
    if (Now - LastInputTimeSeconds > 0.25f)
    {
        TargetMoveAxis = FVector2D::ZeroVector;
        TargetLookAxis = FVector2D::ZeroVector;
    }

    if (FishingComponent && FishingComponent->IsMovementLocked())
    {
        TargetMoveAxis = FVector2D::ZeroVector;
    }

    SmoothedMoveAxis.X = FMath::FInterpTo(SmoothedMoveAxis.X, TargetMoveAxis.X, DeltaTime, 10.0f);
    SmoothedMoveAxis.Y = FMath::FInterpTo(SmoothedMoveAxis.Y, TargetMoveAxis.Y, DeltaTime, 8.0f);
    CurrentSteerRate = SmoothedMoveAxis.X;

    if (Controller && !FMath::IsNearlyZero(CurrentSteerRate, 0.01f))
    {
        const float YawDelta = CurrentSteerRate * 95.0f * DeltaTime;
        AddActorWorldRotation(FRotator(0.0f, YawDelta, 0.0f));
        AddControllerYawInput(YawDelta * 0.4f);
    }

    if (Controller && !FMath::IsNearlyZero(SmoothedMoveAxis.Y, 0.01f))
    {
        AddMovementInput(GetActorForwardVector(), SmoothedMoveAxis.Y);
    }

    // Scale by 30 Hz so a held look stick matches the old once-per-packet rate.
    if (!FMath::IsNearlyZero(TargetLookAxis.X, 0.001f) || !FMath::IsNearlyZero(TargetLookAxis.Y, 0.001f))
    {
        const float LookScale = LookSensitivity * DeltaTime * 30.0f;
        AddControllerYawInput(TargetLookAxis.X * LookScale);
        AddControllerPitchInput(TargetLookAxis.Y * LookScale);
    }

    Super::Tick(DeltaTime);

    if (CameraBoom)
    {
        CameraBoom->TargetArmLength = FMath::FInterpTo(
            CameraBoom->TargetArmLength,
            TargetArmLength,
            DeltaTime,
            CameraBlendSpeed
        );

        const FVector DesiredOffset = (CameraMode == EFishingCameraMode::FirstPerson)
            ? FirstPersonSocketOffset
            : ThirdPersonSocketOffset;
        CameraBoom->SocketOffset = FMath::VInterpTo(
            CameraBoom->SocketOffset,
            DesiredOffset,
            DeltaTime,
            CameraBlendSpeed
        );
    }

    if (BobberMesh && LineComponent)
    {
        BobberMesh->SetVisibility(LineComponent->bLineCast);
        if (LineComponent->bLineCast)
        {
            const float T = GetWorld()->GetTimeSeconds();
            const float BobZ = SampleGerstnerWaveZ(FVector2D(LineComponent->BobberLocation.X, LineComponent->BobberLocation.Y), T);
            BobberMesh->SetWorldLocation(FVector(LineComponent->BobberLocation.X, LineComponent->BobberLocation.Y, BobZ + 6.0f));
        }
    }

    // Float and tilt the boat & player smoothly on top of the exact Gerstner wave surface
    if (GetWorld())
    {
        const float T = GetWorld()->GetTimeSeconds();
        const FVector Loc = GetActorLocation();
        const FVector Forward = GetActorForwardVector();
        const FVector Right = GetActorRightVector();

        const float CenterWaveZ = SampleGerstnerWaveZ(FVector2D(Loc.X, Loc.Y), T);
        const float BowZ = SampleGerstnerWaveZ(FVector2D(Loc.X + Forward.X * 140.0f, Loc.Y + Forward.Y * 140.0f), T);
        const float SternZ = SampleGerstnerWaveZ(FVector2D(Loc.X - Forward.X * 140.0f, Loc.Y - Forward.Y * 140.0f), T);
        const float RightZ = SampleGerstnerWaveZ(FVector2D(Loc.X + Right.X * 85.0f, Loc.Y + Right.Y * 85.0f), T);
        const float LeftZ = SampleGerstnerWaveZ(FVector2D(Loc.X - Right.X * 85.0f, Loc.Y - Right.Y * 85.0f), T);

        // Keep boat deck safely above wave crests so water never pokes through the hull
        const float DesiredActorZ = CenterWaveZ + 115.0f;
        const float NewZ = FMath::FInterpTo(Loc.Z, DesiredActorZ, DeltaTime, 12.0f);
        if (!FMath::IsNearlyEqual(NewZ, Loc.Z, 0.05f))
        {
            SetActorLocation(FVector(Loc.X, Loc.Y, NewZ), false, nullptr, ETeleportType::None);
        }

        if (BoatHullMesh)
        {
            const float TargetPitch = FMath::Clamp(FMath::RadiansToDegrees(FMath::Atan2(BowZ - SternZ, 280.0f)), -10.0f, 10.0f);
            const float TargetRoll = FMath::Clamp(FMath::RadiansToDegrees(FMath::Atan2(LeftZ - RightZ, 170.0f)), -10.0f, 10.0f);
            const FRotator CurrentRot = BoatHullMesh->GetRelativeRotation();
            const FRotator TargetRot(TargetPitch, 0.0f, TargetRoll);
            BoatHullMesh->SetRelativeRotation(FMath::RInterpTo(CurrentRot, TargetRot, DeltaTime, 8.0f));
        }
    }
}

void AFishingCharacter::ApplyMoveInput(const FVector2D& MoveAxis)
{
    TargetMoveAxis = MoveAxis;
    LastInputTimeSeconds = GetWorld() ? GetWorld()->GetTimeSeconds() : 0.0f;
}

void AFishingCharacter::SetContinuousBridgeInput(const FVector2D& MoveAxis, const FVector2D& LookAxis)
{
    TargetMoveAxis = MoveAxis;
    TargetLookAxis = LookAxis;
    LastInputTimeSeconds = GetWorld() ? GetWorld()->GetTimeSeconds() : 0.0f;
}

void AFishingCharacter::ApplyLookInput(const FVector2D& LookAxis)
{
    AddControllerYawInput(LookAxis.X * LookSensitivity);
    AddControllerPitchInput(LookAxis.Y * LookSensitivity);
}

void AFishingCharacter::ToggleCameraMode()
{
    const EFishingCameraMode NextMode = (CameraMode == EFishingCameraMode::ThirdPerson)
        ? EFishingCameraMode::FirstPerson
        : EFishingCameraMode::ThirdPerson;
    SetCameraMode(NextMode);
}

void AFishingCharacter::SetCameraMode(EFishingCameraMode NewMode)
{
    CameraMode = NewMode;
    const bool bFirstPerson = (CameraMode == EFishingCameraMode::FirstPerson);

    TargetArmLength = bFirstPerson ? FirstPersonArmLength : ThirdPersonArmLength;
    CameraBoom->bDoCollisionTest = false;
    bUseControllerRotationYaw = bFirstPerson;
    GetCharacterMovement()->bOrientRotationToMovement = !bFirstPerson;
    GetMesh()->SetOwnerNoSee(bFirstPerson);
    if (BodyVisual) BodyVisual->SetOwnerNoSee(bFirstPerson);
    if (HeadVisual) HeadVisual->SetOwnerNoSee(bFirstPerson);
}
