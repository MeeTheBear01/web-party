#include "Player/FishingCharacter.h"
#include "Fishing/FishingComponent.h"
#include "Fishing/FishingRodComponent.h"
#include "Fishing/FishingLineComponent.h"
#include "Fishing/FishingInventoryComponent.h"
#include "Animation/AnimSequence.h"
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
    BobberMesh->SetRelativeScale3D(FVector(0.55f, 0.55f, 0.55f));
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
    static ConstructorHelpers::FObjectFinder<UStaticMesh> RealisticRodFinder(
        TEXT("/Game/Models/Props/SM_FishingRod.SM_FishingRod")
    );
    if (RealisticRodFinder.Succeeded())
    {
        RodMesh->SetStaticMesh(RealisticRodFinder.Object);
        RodMesh->SetRelativeScale3D(FVector(1.0f, 1.0f, 1.0f));
        RodMesh->SetRelativeLocation(FVector(0.0f, 0.0f, 0.0f));
        RodMesh->SetRelativeRotation(FRotator(0.0f, 0.0f, 0.0f));
    }
    else if (CylinderFinder.Succeeded())
    {
        RodMesh->SetStaticMesh(CylinderFinder.Object);
    }
    if (CylinderFinder.Succeeded())
    {
        BodyVisual->SetStaticMesh(CylinderFinder.Object);
    }
    static ConstructorHelpers::FObjectFinder<UStaticMesh> SphereFinder(TEXT("/Engine/BasicShapes/Sphere.Sphere"));
    if (SphereFinder.Succeeded())
    {
        BobberMesh->SetStaticMesh(SphereFinder.Object);
        HeadVisual->SetStaticMesh(SphereFinder.Object);
    }
    static ConstructorHelpers::FObjectFinder<UStaticMesh> CubeFinder(TEXT("/Engine/BasicShapes/Cube.Cube"));
    static ConstructorHelpers::FObjectFinder<UStaticMesh> PlayerBoatFinder(
        TEXT("/Game/Models/Props/SM_PlayerBoat.SM_PlayerBoat")
    );
    if (PlayerBoatFinder.Succeeded())
    {
        BoatHullMesh->SetStaticMesh(PlayerBoatFinder.Object);
        BoatHullMesh->SetRelativeLocation(FVector(20.0f, 0.0f, -69.0f));
        BoatHullMesh->SetRelativeRotation(FRotator(0.0f, 0.0f, 0.0f));
        BoatHullMesh->SetRelativeScale3D(FVector(1.0f, 1.0f, 1.0f));
        BoatBowMesh->SetVisibility(false);
        BoatLeftRail->SetVisibility(false);
        BoatRightRail->SetVisibility(false);
        BoatConsoleMesh->SetVisibility(false);
        BoatTrimMesh->SetVisibility(false);
        BoatMastMesh->SetVisibility(false);
        BoatFlagMesh->SetVisibility(false);
    }
    else if (CubeFinder.Succeeded())
    {
        BoatHullMesh->SetStaticMesh(CubeFinder.Object);
        BoatBowMesh->SetStaticMesh(CubeFinder.Object);
        BoatLeftRail->SetStaticMesh(CubeFinder.Object);
        BoatRightRail->SetStaticMesh(CubeFinder.Object);
        BoatConsoleMesh->SetStaticMesh(CubeFinder.Object);
        BoatTrimMesh->SetStaticMesh(CubeFinder.Object);
        BoatFlagMesh->SetStaticMesh(CubeFinder.Object);
        if (CylinderFinder.Succeeded())
        {
            BoatMastMesh->SetStaticMesh(CylinderFinder.Object);
        }
    }

    const bool bHasSkeletal = GetMesh()->GetSkeletalMeshAsset() != nullptr;
    BodyVisual->SetVisibility(!bHasSkeletal);
    HeadVisual->SetVisibility(!bHasSkeletal);

    // Load skeletal fishing animations bundled in /Game/Models/CharacterBoy/character/SkeletalMeshes/
    static ConstructorHelpers::FObjectFinder<UAnimSequence> AnimIdleFinder(TEXT("/Game/Models/CharacterBoy/character/SkeletalMeshes/characterIdle.characterIdle"));
    static ConstructorHelpers::FObjectFinder<UAnimSequence> AnimCastFinder(TEXT("/Game/Models/CharacterBoy/character/SkeletalMeshes/characterFish_Cast.characterFish_Cast"));
    static ConstructorHelpers::FObjectFinder<UAnimSequence> AnimFishIdleFinder(TEXT("/Game/Models/CharacterBoy/character/SkeletalMeshes/characterFish_Idle.characterFish_Idle"));
    static ConstructorHelpers::FObjectFinder<UAnimSequence> AnimBiteFinder(TEXT("/Game/Models/CharacterBoy/character/SkeletalMeshes/characterFish_Bite.characterFish_Bite"));
    static ConstructorHelpers::FObjectFinder<UAnimSequence> AnimReelFinder(TEXT("/Game/Models/CharacterBoy/character/SkeletalMeshes/characterFish_Reel.characterFish_Reel"));
    static ConstructorHelpers::FObjectFinder<UAnimSequence> AnimCatchFinder(TEXT("/Game/Models/CharacterBoy/character/SkeletalMeshes/characterFish_Catch.characterFish_Catch"));
    static ConstructorHelpers::FObjectFinder<UAnimSequence> AnimCelebrateFinder(TEXT("/Game/Models/CharacterBoy/character/SkeletalMeshes/characterCelebrate.characterCelebrate"));
    if (AnimIdleFinder.Succeeded()) AnimIdle = AnimIdleFinder.Object;
    if (AnimCastFinder.Succeeded()) AnimCast = AnimCastFinder.Object;
    if (AnimFishIdleFinder.Succeeded()) AnimFishIdle = AnimFishIdleFinder.Object;
    if (AnimBiteFinder.Succeeded()) AnimBite = AnimBiteFinder.Object;
    if (AnimReelFinder.Succeeded()) AnimReel = AnimReelFinder.Object;
    if (AnimCatchFinder.Succeeded()) AnimCatch = AnimCatchFinder.Object;
    if (AnimCelebrateFinder.Succeeded()) AnimCelebrate = AnimCelebrateFinder.Object;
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
            const int32 PlayerIdx = LP->GetControllerId();
            const FVector SpawnLoc = (PlayerIdx == 0)
                ? FVector(-400.0f, -420.0f, 115.0f)
                : FVector(-400.0f,  420.0f, 115.0f);
            SetActorLocation(SpawnLoc, false, nullptr, ETeleportType::TeleportPhysics);
            SafeDeckLocation = SpawnLoc;

            const FLinearColor TrimColor = (PlayerIdx == 0)
                ? FLinearColor(0.88f, 0.16f, 0.16f, 1.0f)
                : FLinearColor(0.14f, 0.80f, 0.34f, 1.0f);

            if (BobberMesh)
            {
                if (UMaterialInterface* RedMat = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Models/Props/M_RodTip.M_RodTip")))
                {
                    BobberMesh->SetMaterial(0, RedMat);
                }
            }
            // Attach realistic fishing rod grip directly to RightHand bone (world orientation driven cleanly in Tick!)
            if (RodMesh && GetMesh() && GetMesh()->GetSkeletalMeshAsset())
            {
                FName HandBone = NAME_None;
                static const TCHAR* Candidates[] = { TEXT("RightHand"), TEXT("hand_r"), TEXT("Hand_R"), TEXT("mixamorig:RightHand"), TEXT("hand.R") };
                for (const TCHAR* C : Candidates)
                {
                    if (GetMesh()->GetBoneIndex(FName(C)) != INDEX_NONE)
                    {
                        HandBone = FName(C);
                        break;
                    }
                }
                if (HandBone != NAME_None)
                {
                    RodMesh->AttachToComponent(GetMesh(), FAttachmentTransformRules::SnapToTargetNotIncludingScale, HandBone);
                    RodMesh->SetRelativeLocation(FVector(0.0f, 0.0f, 0.0f));
                    RodMesh->SetRelativeScale3D(FVector(1.0f, 1.0f, 1.0f));
                }
            }
            if (BoatHullMesh && BoatHullMesh->GetNumMaterials() > 3)
            {
                if (UMaterialInstanceDynamic* TrimMID = BoatHullMesh->CreateAndSetMaterialInstanceDynamic(3))
                {
                    TrimMID->SetVectorParameterValue(TEXT("BaseColor"), TrimColor);
                }
            }
            else if (UMaterialInterface* BaseMat = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial")))
            {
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

    UpdateFishingAnimationAndCamera(DeltaTime);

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

void AFishingCharacter::UpdateFishingAnimationAndCamera(float DeltaTime)
{
    if (!FishingComponent)
    {
        return;
    }

    const EFishingState State = FishingComponent->GetState();
    const bool bIsFishing = (State != EFishingState::IDLE) && (State != EFishingState::SUCCESS);
    const bool bIsVictory = (State == EFishingState::SUCCESS);
    const bool bFishingCam = (bIsFishing || bIsVictory) && (CameraMode == EFishingCameraMode::ThirdPerson);

    // Detect rhythmic pull presses during FIGHTING to trigger whip/lean-back action
    const int32 CurPullCount = FishingComponent->GetPullActionCount();
    if (CurPullCount != LastPullActionSeen)
    {
        LastPullActionSeen = CurPullCount;
        PullKickAmount = 1.0f;
        if (GetMesh() && AnimReel && State == EFishingState::FIGHTING)
        {
            GetMesh()->PlayAnimation(AnimReel, true);
            GetMesh()->SetPlayRate(1.85f);
        }
    }
    PullKickAmount = FMath::FInterpTo(PullKickAmount, 0.0f, DeltaTime, 5.5f);

    // 1. Play matching rigged skeletal animation on state transitions
    const uint8 StateByte = static_cast<uint8>(State);
    if (GetMesh() && GetMesh()->GetSkeletalMeshAsset() && LastAnimState != StateByte)
    {
        LastAnimState = StateByte;
        UAnimSequence* Seq = AnimIdle;
        bool bLoop = true;
        float Rate = 1.0f;
        switch (State)
        {
        case EFishingState::CASTING:  Seq = AnimCast ? AnimCast : AnimFishIdle; bLoop = false; Rate = 1.25f; break;
        case EFishingState::WAITING:  Seq = AnimFishIdle ? AnimFishIdle : AnimIdle; bLoop = true; Rate = 0.9f; break;
        case EFishingState::BITE:     Seq = AnimBite ? AnimBite : AnimReel; bLoop = true; Rate = 1.35f; break;
        case EFishingState::FIGHTING: Seq = AnimReel ? AnimReel : AnimBite; bLoop = true; Rate = 1.35f; break;
        case EFishingState::CATCHING: Seq = AnimCatch ? AnimCatch : AnimCelebrate; bLoop = false; Rate = 1.1f; break;
        case EFishingState::SUCCESS:  Seq = AnimCelebrate ? AnimCelebrate : AnimCatch; bLoop = true; Rate = 1.0f; break;
        case EFishingState::IDLE:
        default:                      Seq = AnimIdle; bLoop = true; Rate = 1.0f; break;
        }
        if (Seq)
        {
            GetMesh()->PlayAnimation(Seq, bLoop);
            GetMesh()->SetPlayRate(Rate);
        }
    }

    // Keep feet planted cleanly on the teak deck; skeletal animations + rod flex drive the pose naturally
    if (GetMesh())
    {
        GetMesh()->SetRelativeRotation(FRotator(0.0f, -90.0f, 0.0f));

        // Drive expressive facial morph targets smoothly per fishing state (graceful no-op if a morph isn't present)
        const float TNow = GetWorld() ? GetWorld()->GetTimeSeconds() : 0.0f;
        float TargetSmile = 0.25f;
        float TargetHappy = 0.0f;
        float TargetSurprised = 0.0f;
        float TargetMouthOpen = 0.0f;

        // Natural gentle blink every ~4.2 seconds
        const float BlinkPhase = FMath::Fmod(TNow, 4.2f);
        const float TargetBlink = (BlinkPhase > 4.02f) ? FMath::Sin(((BlinkPhase - 4.02f) / 0.18f) * PI) : 0.0f;

        switch (State)
        {
        case EFishingState::CASTING:
            TargetSurprised = 0.45f;
            TargetSmile = 0.20f;
            TargetMouthOpen = 0.15f;
            break;
        case EFishingState::WAITING:
            TargetSmile = 0.30f;
            break;
        case EFishingState::BITE:
            TargetSurprised = 0.90f;
            TargetMouthOpen = 0.55f;
            TargetSmile = 0.25f;
            break;
        case EFishingState::FIGHTING:
        {
            const float Tension = LineComponent ? FMath::Clamp(LineComponent->Tension, 0.0f, 1.0f) : 0.4f;
            TargetSurprised = 0.30f + Tension * 0.30f;
            TargetMouthOpen = 0.25f + PullKickAmount * 0.45f;
            TargetSmile = 0.40f;
            break;
        }
        case EFishingState::CATCHING:
        case EFishingState::SUCCESS:
            TargetHappy = 1.0f;
            TargetSmile = 1.0f;
            TargetMouthOpen = 0.45f + 0.25f * FMath::Abs(FMath::Sin(TNow * 4.0f));
            break;
        case EFishingState::IDLE:
        default:
            TargetSmile = 0.25f;
            break;
        }

        auto BlendMorph = [&](FName MorphName, float TargetVal, float Speed)
        {
            const float Cur = GetMesh()->GetMorphTarget(MorphName);
            GetMesh()->SetMorphTarget(MorphName, FMath::FInterpTo(Cur, TargetVal, DeltaTime, Speed));
        };
        BlendMorph(TEXT("Smile"),       TargetSmile,     8.0f);
        BlendMorph(TEXT("Happy"),       TargetHappy,     8.0f);
        BlendMorph(TEXT("Surprised"),   TargetSurprised, 10.0f);
        BlendMorph(TEXT("Mouth_Open"),  TargetMouthOpen, 10.0f);
        BlendMorph(TEXT("Blink_Left"),  TargetBlink,     24.0f);
        BlendMorph(TEXT("Blink_Right"), TargetBlink,     24.0f);
    }

    // 2. Side-3/4 cinematic fishing camera OR front-3/4 victory celebration camera
    if (CameraBoom)
    {
        float DesiredArm = TargetArmLength;
        FVector DesiredOffset = (CameraMode == EFishingCameraMode::FirstPerson) ? FirstPersonSocketOffset : ThirdPersonSocketOffset;
        if (bIsVictory && CameraMode == EFishingCameraMode::ThirdPerson)
        {
            DesiredArm = 330.0f;
            DesiredOffset = FVector(0.0f, 0.0f, 45.0f);
        }
        else if (bIsFishing && CameraMode == EFishingCameraMode::ThirdPerson)
        {
            DesiredArm = FishingArmLength;
            DesiredOffset = FishingSocketOffset;
        }

        CameraBoom->TargetArmLength = FMath::FInterpTo(CameraBoom->TargetArmLength, DesiredArm, DeltaTime, 4.5f);
        CameraBoom->SocketOffset = FMath::VInterpTo(CameraBoom->SocketOffset, DesiredOffset, DeltaTime, 4.5f);
    }

    if (APlayerController* PC = Cast<APlayerController>(GetController()))
    {
        if (bIsVictory && CameraMode == EFishingCameraMode::ThirdPerson)
        {
            // Swing around to front 3/4 view so you see the character celebrating!
            const FRotator VictoryRot(-12.0f, GetActorRotation().Yaw + 155.0f, 0.0f);
            PC->SetControlRotation(FMath::RInterpTo(PC->GetControlRotation(), VictoryRot, DeltaTime, 3.8f));
            bWasInFishingCamera = true;
        }
        else if (bFishingCam)
        {
            // Balanced 3/4 diagonal angle keeping boat, character, full rod, curved line & bobber inside frame
            const FRotator DesiredRot(-18.0f, GetActorRotation().Yaw + 26.0f, 0.0f);
            PC->SetControlRotation(FMath::RInterpTo(PC->GetControlRotation(), DesiredRot, DeltaTime, 3.8f));
            bWasInFishingCamera = true;
        }
        else if (bWasInFishingCamera)
        {
            const FRotator ReturnRot(-16.0f, GetActorRotation().Yaw, 0.0f);
            PC->SetControlRotation(FMath::RInterpTo(PC->GetControlRotation(), ReturnRot, DeltaTime, 4.2f));
            if (FMath::Abs(FMath::FindDeltaAngleDegrees(PC->GetControlRotation().Yaw, GetActorRotation().Yaw)) < 2.0f)
            {
                bWasInFishingCamera = false;
            }
        }
    }

    // 3. Drive rod world orientation directly from actor forward (keeps grip glued to RightHand bone!)
    // Local +Z of SM_FishingRod is the blank; negative Pitch tilts +Z diagonally FORWARD over the bow toward the water.
    if (RodMesh)
    {
        const float TimeSec = GetWorld() ? GetWorld()->GetTimeSeconds() : 0.0f;
        float TargetPitch = -46.0f;
        float YawOffset = 4.0f;
        if (State == EFishingState::CASTING)       { TargetPitch = -22.0f; YawOffset = 6.0f; }
        else if (State == EFishingState::WAITING)  { TargetPitch = -56.0f + FMath::Sin(TimeSec * 2.0f) * 1.8f; YawOffset = 4.0f; }
        else if (State == EFishingState::BITE)     { TargetPitch = -64.0f + FMath::Sin(TimeSec * 18.0f) * 6.0f; YawOffset = 3.0f; }
        else if (State == EFishingState::FIGHTING)
        {
            const float Tension = LineComponent ? FMath::Clamp(LineComponent->Tension, 0.0f, 1.0f) : 0.4f;
            TargetPitch = -56.0f - Tension * 14.0f + PullKickAmount * 28.0f + FMath::Sin(TimeSec * 12.0f) * 5.5f;
            YawOffset = 3.0f + FMath::Sin(TimeSec * 6.0f) * 3.0f;
        }
        else if (State == EFishingState::SUCCESS)  { TargetPitch = -26.0f; YawOffset = 10.0f; }
        const FRotator DesiredWorldRot(TargetPitch, GetActorRotation().Yaw + YawOffset, 0.0f);
        RodMesh->SetWorldRotation(FMath::RInterpTo(RodMesh->GetComponentRotation(), DesiredWorldRot, DeltaTime, 12.0f));
    }

    // 4. Reel the bobber progressively closer to the boat on each pull from the actual cast distance
    if (LineComponent && LineComponent->bLineCast && (State == EFishingState::FIGHTING || State == EFishingState::CATCHING))
    {
        const float StartDist = FishingComponent->GetCastDistance();
        const float CastDist = FMath::Lerp(StartDist, 210.0f, FishingComponent->GetFightProgress());
        const FVector TargetBobber = GetActorLocation() + GetActorForwardVector() * CastDist;
        LineComponent->BobberLocation = FMath::VInterpTo(LineComponent->BobberLocation, TargetBobber, DeltaTime, 5.5f);
    }
}

FVector AFishingCharacter::GetRodTipWorldLocation() const
{
    if (RodMesh && RodMesh->GetStaticMesh())
    {
        // SM_FishingRod extends straight along local +Z from 0 (grip) to 245 (red tip guide)
        return RodMesh->GetComponentTransform().TransformPosition(FVector(0.0f, 0.0f, 245.0f));
    }
    return GetActorLocation() + GetActorForwardVector() * 140.0f + FVector(0.0f, 0.0f, 120.0f);
}

FVector AFishingCharacter::GetBobberWorldLocation() const
{
    if (BobberMesh)
    {
        return BobberMesh->GetComponentLocation();
    }
    if (LineComponent)
    {
        return LineComponent->BobberLocation;
    }
    return GetActorLocation() + GetActorForwardVector() * 620.0f;
}
