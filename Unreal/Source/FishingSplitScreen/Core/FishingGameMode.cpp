#include "Core/FishingGameMode.h"
#include "Core/FishingGameInstance.h"
#include "Core/FishingPlayerState.h"
#include "Player/FishingCharacter.h"
#include "Player/FishingPlayerController.h"
#include "UI/FishingHUD.h"
#include "World/FishManager.h"
#include "Animation/AnimSequence.h"
#include "Animation/SkeletalMeshActor.h"
#include "AssetRegistry/AssetData.h"
#include "AssetRegistry/AssetRegistryModule.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/PointLightComponent.h"
#include "Components/SkyLightComponent.h"
#include "Components/SkeletalMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/DirectionalLight.h"
#include "Engine/PointLight.h"
#include "Engine/PostProcessVolume.h"
#include "Engine/SkyLight.h"
#include "Engine/SkeletalMesh.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "GameFramework/PlayerStart.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"
#include "Modules/ModuleManager.h"

AFishingGameMode::AFishingGameMode()
{
    PrimaryActorTick.bCanEverTick = true;
    PlayerControllerClass = AFishingPlayerController::StaticClass();
    DefaultPawnClass = AFishingCharacter::StaticClass();
    PlayerStateClass = AFishingPlayerState::StaticClass();
    HUDClass = AFishingHUD::StaticClass();
}

static void SpawnAllMeshesInFolder(
    UWorld* World,
    const FName PackagePath,
    const FVector& Location,
    const FRotator& Rotation,
    const FVector& Scale,
    const TArray<FString>& SkipSubstrings)
{
    if (!World) return;

    FAssetRegistryModule& AssetRegistryModule = FModuleManager::LoadModuleChecked<FAssetRegistryModule>(TEXT("AssetRegistry"));
    AssetRegistryModule.Get().ScanPathsSynchronous({ PackagePath.ToString() }, true);
    TArray<FAssetData> Assets;
    FARFilter Filter;
    Filter.PackagePaths.Add(PackagePath);
    Filter.ClassPaths.Add(UStaticMesh::StaticClass()->GetClassPathName());
    Filter.bRecursivePaths = true;
    AssetRegistryModule.Get().GetAssets(Filter, Assets);

    FActorSpawnParameters Params;
    Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;

    for (const FAssetData& Asset : Assets)
    {
        const FString AssetName = Asset.AssetName.ToString();
        bool bSkip = false;
        for (const FString& Skip : SkipSubstrings)
        {
            if (AssetName.Contains(Skip))
            {
                bSkip = true;
                break;
            }
        }
        if (bSkip) continue;

        if (UStaticMesh* Mesh = Cast<UStaticMesh>(Asset.ToSoftObjectPath().TryLoad()))
        {
            if (AStaticMeshActor* Actor = World->SpawnActor<AStaticMeshActor>(Location, Rotation, Params))
            {
                Actor->SetMobility(EComponentMobility::Movable);
                Actor->SetActorEnableCollision(false);
                Actor->GetStaticMeshComponent()->SetStaticMesh(Mesh);
                Actor->GetStaticMeshComponent()->SetCastShadow(false);
                Actor->GetStaticMeshComponent()->bDisallowNanite = true;
                Actor->SetActorScale3D(Scale);
            }
        }
    }
}

void AFishingGameMode::InitGame(const FString& MapName, const FString& Options, FString& ErrorMessage)
{
    Super::InitGame(MapName, Options, ErrorMessage);

    UWorld* World = GetWorld();
    if (!World)
    {
        return;
    }

    bool bHasP1Start = false;
    bool bHasP2Start = false;
    TArray<APlayerStart*> StartsToDestroy;
    for (TActorIterator<APlayerStart> It(World); It; ++It)
    {
        if (It->PlayerStartTag == FName(TEXT("Player1Start")))
        {
            bHasP1Start = true;
            It->SetActorLocation(FVector(-400.0f, -680.0f, 115.0f));
        }
        else if (It->PlayerStartTag == FName(TEXT("Player2Start")))
        {
            bHasP2Start = true;
            It->SetActorLocation(FVector(-400.0f, 680.0f, 115.0f));
        }
        else StartsToDestroy.Add(*It);
    }
    for (APlayerStart* OldStart : StartsToDestroy)
    {
        OldStart->Destroy();
    }

    FActorSpawnParameters SpawnParams;
    SpawnParams.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;

    // Force daytime dynamic lighting so r.AllowStaticLighting=False renders cleanly
    bool bHasDirLight = false;
    bool bHasSkyLight = false;
    for (TActorIterator<ADirectionalLight> It(World); It; ++It)
    {
        bHasDirLight = true;
        It->SetActorRotation(FRotator(-35.0f, 35.0f, 0.0f));
        if (UDirectionalLightComponent* DLC = Cast<UDirectionalLightComponent>(It->GetLightComponent()))
        {
            DLC->SetMobility(EComponentMobility::Movable);
            DLC->SetAtmosphereSunLight(true);
            DLC->SetIntensity(14.0f);
            DLC->SetLightColor(FLinearColor(1.0f, 0.96f, 0.89f));
        }
    }
    if (!bHasDirLight)
    {
        if (ADirectionalLight* Dir = World->SpawnActor<ADirectionalLight>(FVector(0, 0, 1000), FRotator(-35.0f, 35.0f, 0.0f), SpawnParams))
        {
            if (UDirectionalLightComponent* DLC = Cast<UDirectionalLightComponent>(Dir->GetLightComponent()))
            {
                DLC->SetMobility(EComponentMobility::Movable);
                DLC->SetAtmosphereSunLight(true);
                DLC->SetIntensity(14.0f);
                DLC->SetLightColor(FLinearColor(1.0f, 0.96f, 0.89f));
            }
        }
    }
    for (TActorIterator<ASkyLight> It(World); It; ++It)
    {
        bHasSkyLight = true;
        if (USkyLightComponent* SLC = It->GetLightComponent())
        {
            SLC->SetMobility(EComponentMobility::Movable);
            SLC->bRealTimeCapture = true;
            SLC->SetIntensity(3.5f);
            SLC->SetLightColor(FLinearColor(0.88f, 0.94f, 1.0f));
            SLC->RecaptureSky();
        }
    }
    if (!bHasSkyLight)
    {
        if (ASkyLight* Sky = World->SpawnActor<ASkyLight>(FVector(0, 0, 500), FRotator::ZeroRotator, SpawnParams))
        {
            if (USkyLightComponent* SLC = Sky->GetLightComponent())
            {
                SLC->SetMobility(EComponentMobility::Movable);
                SLC->bRealTimeCapture = true;
                SLC->SetIntensity(3.5f);
                SLC->SetLightColor(FLinearColor(0.88f, 0.94f, 1.0f));
                SLC->RecaptureSky();
            }
        }
    }
    if (APostProcessVolume* PPV = World->SpawnActor<APostProcessVolume>(FVector::ZeroVector, FRotator::ZeroRotator, SpawnParams))
    {
        PPV->bUnbound = true;
        PPV->Settings.bOverride_AutoExposureMethod = true;
        PPV->Settings.AutoExposureMethod = EAutoExposureMethod::AEM_Histogram;
        PPV->Settings.bOverride_AutoExposureBias = true;
        PPV->Settings.AutoExposureBias = 1.0f;
        PPV->Settings.bOverride_AutoExposureMinBrightness = true;
        PPV->Settings.AutoExposureMinBrightness = 0.05f;
        PPV->Settings.bOverride_AutoExposureMaxBrightness = true;
        PPV->Settings.AutoExposureMaxBrightness = 1.6f;
    }

    // Remove Template_Default's floor and oversized/duplicate level meshes from L_FishingLake.umap
    TArray<AStaticMeshActor*> StaticActorsToDestroy;
    for (TActorIterator<AStaticMeshActor> It(World); It; ++It)
    {
        const FString Name = It->GetName();
#if WITH_EDITOR
        const FString Label = It->GetActorLabel();
#else
        const FString Label = Name;
#endif
        const UStaticMesh* Mesh = It->GetStaticMeshComponent() ? It->GetStaticMeshComponent()->GetStaticMesh() : nullptr;
        const FString MeshPath = Mesh ? Mesh->GetPathName() : FString();
        if (Name.Contains(TEXT("Floor")) || Label.Contains(TEXT("Floor")) ||
            Name.Contains(TEXT("BoatDeck")) || Label.Contains(TEXT("BoatDeck")) ||
            Name.Contains(TEXT("OceanWater")) || Label.Contains(TEXT("OceanWater")) ||
            Name.Contains(TEXT("SeaKeep")) || Label.Contains(TEXT("SeaKeep")) ||
            Name.Contains(TEXT("TheMill")) || Label.Contains(TEXT("TheMill")) ||
            MeshPath.Contains(TEXT("/SeaKeep/")) ||
            MeshPath.Contains(TEXT("/TheMill/")))
        {
            StaticActorsToDestroy.Add(*It);
        }
    }
    for (AStaticMeshActor* ActorToRemove : StaticActorsToDestroy)
    {
        ActorToRemove->Destroy();
    }

    // Spawn invisible BlockAll collision floor + dense Gerstner-wave SM_OceanGrid
    UStaticMesh* PlaneMesh = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Plane.Plane"));
    UStaticMesh* OceanGridMesh = LoadObject<UStaticMesh>(nullptr, TEXT("/Game/Water/SM_OceanGrid.SM_OceanGrid"));
    UMaterialInterface* RealOceanMat = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Materials/M_RealOcean.M_RealOcean"));

    if (PlaneMesh)
    {
        if (AStaticMeshActor* OceanCollider = World->SpawnActor<AStaticMeshActor>(FVector(0.0f, 0.0f, -6.0f), FRotator::ZeroRotator, SpawnParams))
        {
            OceanCollider->SetMobility(EComponentMobility::Movable);
            OceanCollider->SetActorEnableCollision(true);
            OceanCollider->SetActorHiddenInGame(true);
            OceanCollider->GetStaticMeshComponent()->SetCollisionProfileName(TEXT("BlockAll"));
            OceanCollider->GetStaticMeshComponent()->SetStaticMesh(PlaneMesh);
            OceanCollider->SetActorScale3D(FVector(2000.0f, 2000.0f, 1.0f));
        }
    }

    if (OceanGridMesh)
    {
        if (AStaticMeshActor* OceanSurface = World->SpawnActor<AStaticMeshActor>(FVector(0.0f, 0.0f, 0.0f), FRotator::ZeroRotator, SpawnParams))
        {
            OceanSurface->SetMobility(EComponentMobility::Movable);
            OceanSurface->SetActorEnableCollision(false);
            OceanSurface->GetStaticMeshComponent()->SetStaticMesh(OceanGridMesh);
            OceanSurface->GetStaticMeshComponent()->SetCastShadow(false);
            OceanSurface->SetActorScale3D(FVector(2.5f, 2.5f, 1.0f));
            if (RealOceanMat)
            {
                OceanSurface->GetStaticMeshComponent()->SetMaterial(0, RealOceanMat);
            }
        }
    }

    // Spawn ALL StaticMeshes of SeaKeep & TheMill as complete island landmarks in the distance
    SpawnAllMeshesInFolder(
        World,
        FName(TEXT("/Game/Models/SeaKeep/sea_keep_lonely_watcher/StaticMeshes")),
        FVector(7500.0f, -3500.0f, 0.0f),
        FRotator(0.0f, 160.0f, 0.0f),
        FVector(0.08f),
        { TEXT("Sky_Sky"), TEXT("Sea_Sea") }
    );
    SpawnAllMeshesInFolder(
        World,
        FName(TEXT("/Game/Models/TheMill/the_mill/StaticMeshes")),
        FVector(7500.0f, 3500.0f, 0.0f),
        FRotator(0.0f, 200.0f, 0.0f),
        FVector(0.08f),
        {}
    );

    if (!bHasP1Start)
    {
        if (APlayerStart* P1 = World->SpawnActor<APlayerStart>(FVector(-400.0f, -720.0f, 115.0f), FRotator(0.0f, 6.0f, 0.0f), SpawnParams))
        {
            P1->PlayerStartTag = FName(TEXT("Player1Start"));
        }
    }
    if (!bHasP2Start)
    {
        if (APlayerStart* P2 = World->SpawnActor<APlayerStart>(FVector(-400.0f, 720.0f, 115.0f), FRotator(0.0f, -6.0f, 0.0f), SpawnParams))
        {
            P2->PlayerStartTag = FName(TEXT("Player2Start"));
        }
    }

    bool bHasFishManager = false;
    for (TActorIterator<AFishManager> It(World); It; ++It)
    {
        bHasFishManager = true;
        break;
    }
    if (!bHasFishManager)
    {
        World->SpawnActor<AFishManager>(FVector(900.0f, 0.0f, 0.0f), FRotator::ZeroRotator, SpawnParams);
    }

    // Spawn Blender-crafted coastal fishing props (lighthouse, bobbing buoys, floating docks, palm trees)
    FloatingProps.Reset();
    auto SpawnProp = [&](const TCHAR* AssetPath, const FVector& Loc, const FRotator& Rot, const FVector& Scale) -> AStaticMeshActor*
    {
        UStaticMesh* Mesh = LoadObject<UStaticMesh>(nullptr, AssetPath);
        if (!Mesh) return nullptr;
        AStaticMeshActor* Actor = World->SpawnActor<AStaticMeshActor>(Loc, Rot, SpawnParams);
        if (!Actor) return nullptr;
        Actor->SetMobility(EComponentMobility::Movable);
        Actor->SetActorEnableCollision(false);
        Actor->GetStaticMeshComponent()->SetStaticMesh(Mesh);
        Actor->GetStaticMeshComponent()->SetCastShadow(true);
        Actor->GetStaticMeshComponent()->bDisallowNanite = true;
        Actor->SetActorScale3D(Scale);
        return Actor;
    };

    auto SpawnWarmLight = [&](const FVector& Loc, float Intensity, float Radius)
    {
        if (APointLight* Light = World->SpawnActor<APointLight>(Loc, FRotator::ZeroRotator, SpawnParams))
        {
            if (UPointLightComponent* PLC = Light->PointLightComponent)
            {
                PLC->SetMobility(EComponentMobility::Movable);
                PLC->SetLightColor(FLinearColor(1.0f, 0.78f, 0.35f));
                PLC->SetIntensity(Intensity);
                PLC->SetAttenuationRadius(Radius);
                PLC->SetCastShadows(false);
            }
        }
    };

    // Scenic coastal lighthouse ahead on the horizon with glowing beacon
    SpawnProp(TEXT("/Game/Models/Props/SM_Lighthouse.SM_Lighthouse"), FVector(6200.0f, 0.0f, -60.0f), FRotator(0.0f, 180.0f, 0.0f), FVector(1.35f));
    SpawnWarmLight(FVector(6200.0f, 0.0f, 2550.0f), 120000.0f, 4500.0f);

    // 6 bobbing red-and-white navigation buoys forming a fishing channel
    const TArray<FVector> BuoyLocs = {
        FVector(1050.0f, -880.0f, 0.0f),
        FVector(1050.0f,  880.0f, 0.0f),
        FVector(2150.0f, -1250.0f, 0.0f),
        FVector(2150.0f,  1250.0f, 0.0f),
        FVector(3450.0f, -950.0f, 0.0f),
        FVector(3450.0f,  950.0f, 0.0f),
    };
    for (const FVector& BLoc : BuoyLocs)
    {
        if (AStaticMeshActor* Buoy = SpawnProp(TEXT("/Game/Models/Props/SM_Buoy.SM_Buoy"), BLoc, FRotator::ZeroRotator, FVector(0.95f)))
        {
            FloatingProps.Add({ Buoy, -12.0f, 1.0f });
        }
    }

    // 2 floating wooden fishing docks flanking the players with warm lantern lights
    const TArray<TPair<FVector, float>> DockSpecs = {
        { FVector(-150.0f, -1250.0f, 0.0f),  18.0f },
        { FVector(-150.0f,  1250.0f, 0.0f), -18.0f },
    };
    for (const auto& Spec : DockSpecs)
    {
        if (AStaticMeshActor* Dock = SpawnProp(TEXT("/Game/Models/Props/SM_FishingDock.SM_FishingDock"), Spec.Key, FRotator(0.0f, Spec.Value, 0.0f), FVector(1.3f)))
        {
            FloatingProps.Add({ Dock, 10.0f, 0.45f });
            SpawnWarmLight(Spec.Key + FVector(220.0f, -140.0f, 360.0f), 18000.0f, 1600.0f);
        }
    }

    // Sandy/rocky island base mound under the lighthouse & palm trees so trunks are firmly grounded
    if (UStaticMesh* SphereMesh = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Sphere.Sphere")))
    {
        if (AStaticMeshActor* IslandMound = World->SpawnActor<AStaticMeshActor>(FVector(6150.0f, 0.0f, -260.0f), FRotator::ZeroRotator, SpawnParams))
        {
            IslandMound->SetMobility(EComponentMobility::Movable);
            IslandMound->SetActorEnableCollision(false);
            IslandMound->GetStaticMeshComponent()->SetStaticMesh(SphereMesh);
            IslandMound->GetStaticMeshComponent()->SetCastShadow(true);
            IslandMound->SetActorScale3D(FVector(24.0f, 22.0f, 6.2f));
            if (UMaterialInterface* BaseMat = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial")))
            {
                if (UMaterialInstanceDynamic* SandMID = IslandMound->GetStaticMeshComponent()->CreateDynamicMaterialInstance(0, BaseMat))
                {
                    SandMID->SetVectorParameterValue(TEXT("BaseColor"), FLinearColor(0.68f, 0.56f, 0.36f, 1.0f));
                }
            }
        }
    }

    // Tropical palm trees grounded into the lighthouse sandbar and flanking coastal islands
    const TArray<TPair<FVector, float>> PalmSpecs = {
        { FVector(5750.0f, -380.0f, -5.0f),  15.0f },
        { FVector(5950.0f,  460.0f, -5.0f), 140.0f },
        { FVector(6380.0f, -290.0f, -5.0f), 260.0f },
        { FVector(6320.0f,  360.0f, -5.0f),  75.0f },
        { FVector(6850.0f, -2950.0f, -15.0f), 40.0f },
        { FVector(7150.0f, -2550.0f, -15.0f), 190.0f },
        { FVector(6850.0f,  2950.0f, -15.0f), 115.0f },
        { FVector(7150.0f,  2550.0f, -15.0f), 310.0f },
    };
    for (int32 i = 0; i < PalmSpecs.Num(); ++i)
    {
        const float Sc = 1.25f + (i % 3) * 0.22f;
        SpawnProp(TEXT("/Game/Models/Props/SM_PalmTree.SM_PalmTree"), PalmSpecs[i].Key, FRotator(0.0f, PalmSpecs[i].Value, 0.0f), FVector(Sc));
    }
}

void AFishingGameMode::Tick(float DeltaTime)
{
    Super::Tick(DeltaTime);

    UWorld* World = GetWorld();
    if (!World || FloatingProps.Num() == 0)
    {
        return;
    }

    const float T = World->GetTimeSeconds();
    for (const FFloatingPropEntry& Entry : FloatingProps)
    {
        AActor* Act = Entry.Actor.Get();
        if (!Act) continue;

        const FVector Loc = Act->GetActorLocation();
        const float WaveZ = AFishingCharacter::SampleGerstnerWaveZ(FVector2D(Loc.X, Loc.Y), T);
        const float WaveX = AFishingCharacter::SampleGerstnerWaveZ(FVector2D(Loc.X + 90.0f, Loc.Y), T);
        const float WaveY = AFishingCharacter::SampleGerstnerWaveZ(FVector2D(Loc.X, Loc.Y + 90.0f), T);

        const float TargetZ = WaveZ + Entry.BaseZOffset;
        const float NewZ = FMath::FInterpTo(Loc.Z, TargetZ, DeltaTime, 4.0f);
        Act->SetActorLocation(FVector(Loc.X, Loc.Y, NewZ), false, nullptr, ETeleportType::None);

        const FRotator CurRot = Act->GetActorRotation();
        const float Pitch = FMath::Clamp(FMath::RadiansToDegrees(FMath::Atan2(WaveX - WaveZ, 90.0f)) * Entry.TiltScale, -9.0f, 9.0f);
        const float Roll = FMath::Clamp(FMath::RadiansToDegrees(FMath::Atan2(WaveZ - WaveY, 90.0f)) * Entry.TiltScale, -9.0f, 9.0f);
        Act->SetActorRotation(FMath::RInterpTo(CurRot, FRotator(Pitch, CurRot.Yaw, Roll), DeltaTime, 3.5f));
    }
}

void AFishingGameMode::StartPlay()
{
    if (UFishingGameInstance* FishingGI = Cast<UFishingGameInstance>(GetGameInstance()))
    {
        FishingGI->EnsureTwoLocalPlayers();
    }

    Super::StartPlay();
}

AActor* AFishingGameMode::ChoosePlayerStart_Implementation(AController* Player)
{
    const APlayerController* PC = Cast<APlayerController>(Player);
    const int32 LocalIndex = (PC && PC->GetLocalPlayer()) ? PC->GetLocalPlayer()->GetControllerId() : 0;
    const FName DesiredTag = (LocalIndex == 0) ? FName(TEXT("Player1Start")) : FName(TEXT("Player2Start"));

    for (TActorIterator<APlayerStart> It(GetWorld()); It; ++It)
    {
        if (It->PlayerStartTag == DesiredTag)
        {
            return *It;
        }
    }

    return Super::ChoosePlayerStart_Implementation(Player);
}
