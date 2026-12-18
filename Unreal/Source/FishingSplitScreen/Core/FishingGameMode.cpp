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
#include "Components/SkeletalMeshComponent.h"
#include "Components/StaticMeshComponent.h"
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
        if (It->PlayerStartTag == FName(TEXT("Player1Start"))) bHasP1Start = true;
        else if (It->PlayerStartTag == FName(TEXT("Player2Start"))) bHasP2Start = true;
        else StartsToDestroy.Add(*It);
    }
    for (APlayerStart* OldStart : StartsToDestroy)
    {
        OldStart->Destroy();
    }

    FActorSpawnParameters SpawnParams;
    SpawnParams.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;

    // Remove Template_Default's floor so OceanWater is clean without Z-fighting
    TArray<AStaticMeshActor*> FloorsToDestroy;
    for (TActorIterator<AStaticMeshActor> It(World); It; ++It)
    {
        if (It->GetName().Contains(TEXT("Floor")))
        {
            FloorsToDestroy.Add(*It);
        }
    }
    for (AStaticMeshActor* FloorActor : FloorsToDestroy)
    {
        FloorActor->Destroy();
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
        if (APlayerStart* P1 = World->SpawnActor<APlayerStart>(FVector(-400.0f, -550.0f, 115.0f), FRotator(0.0f, 6.0f, 0.0f), SpawnParams))
        {
            P1->PlayerStartTag = FName(TEXT("Player1Start"));
        }
    }
    if (!bHasP2Start)
    {
        if (APlayerStart* P2 = World->SpawnActor<APlayerStart>(FVector(-400.0f, 550.0f, 115.0f), FRotator(0.0f, -6.0f, 0.0f), SpawnParams))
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
