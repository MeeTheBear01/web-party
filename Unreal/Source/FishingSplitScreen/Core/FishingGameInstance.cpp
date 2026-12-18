#include "Core/FishingGameInstance.h"
#include "FishingSplitScreen.h"
#include "Player/FishingPlayerController.h"
#include "Engine/LocalPlayer.h"
#include "Engine/World.h"
#include "Engine/GameViewportClient.h"
#include "GameFramework/GameUserSettings.h"
#include "Async/Async.h"
#include "Dom/JsonObject.h"
#include "IPixelStreaming2InputHandler.h"
#include "IPixelStreaming2Module.h"
#include "IPixelStreaming2Streamer.h"
#include "Modules/ModuleManager.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "Serialization/MemoryReader.h"
#include "UObject/UObjectGlobals.h"

void UFishingGameInstance::Init()
{
    Super::Init();

    if (UGameViewportClient* ViewportClient = GetGameViewportClient())
    {
        ViewportClient->SetForceDisableSplitscreen(false);
    }

    PostLoadMapHandle = FCoreUObjectDelegates::PostLoadMapWithWorld.AddUObject(
        this,
        &UFishingGameInstance::OnPostLoadMapWithWorld
    );
}

void UFishingGameInstance::Shutdown()
{
    if (PostLoadMapHandle.IsValid())
    {
        FCoreUObjectDelegates::PostLoadMapWithWorld.Remove(PostLoadMapHandle);
        PostLoadMapHandle.Reset();
    }

    Super::Shutdown();
}

void UFishingGameInstance::OnPostLoadMapWithWorld(UWorld* LoadedWorld)
{
    if (!LoadedWorld || LoadedWorld->GetGameInstance() != this)
    {
        return;
    }

    EnsureTwoLocalPlayers();
    BindPixelStreamingInput();
}

void UFishingGameInstance::BindPixelStreamingInput()
{
    if (bPixelStreamingInputBound)
    {
        return;
    }

    if (IPixelStreaming2Module* PS2Module = FModuleManager::GetModulePtr<IPixelStreaming2Module>(TEXT("PixelStreaming2")))
    {
        PS2Module->ForEachStreamer([this](TSharedPtr<IPixelStreaming2Streamer> Streamer)
        {
            if (!Streamer.IsValid())
            {
                return;
            }
            if (TSharedPtr<IPixelStreaming2InputHandler> InputHandler = Streamer->GetInputHandler().Pin())
            {
                bPixelStreamingInputBound = true;
                InputHandler->RegisterMessageHandler(
                    TEXT("UIInteraction"),
                    [WeakThis = TWeakObjectPtr<UFishingGameInstance>(this)](FString /*SourceId*/, FMemoryReader Ar)
                    {
                        if (Ar.TotalSize() < 2)
                        {
                            return;
                        }
                        uint16 StringLength = 0;
                        Ar << StringLength;
                        if (Ar.TotalSize() < static_cast<int64>(2 + StringLength * sizeof(TCHAR)))
                        {
                            return;
                        }
                        FString Descriptor;
                        Descriptor.GetCharArray().SetNumUninitialized(StringLength + 1);
                        Ar.Serialize(Descriptor.GetCharArray().GetData(), StringLength * sizeof(TCHAR));
                        Descriptor.GetCharArray()[StringLength] = TEXT('\0');

                        AsyncTask(ENamedThreads::GameThread, [WeakThis, Descriptor]()
                        {
                            if (WeakThis.IsValid())
                            {
                                WeakThis->HandlePixelStreamingUIInteraction(Descriptor);
                            }
                        });
                    }
                );
                UE_LOG(LogFishingSplitScreen, Log, TEXT("Bound PixelStreaming2 UIInteraction handler for Gamepad/Keyboard Bridge."));
            }
        });
    }
}

void UFishingGameInstance::EnsureTwoLocalPlayers()
{
    const TArray<ULocalPlayer*>& CurrentPlayers = GetLocalPlayers();
    if (CurrentPlayers.Num() >= RequiredLocalPlayers)
    {
        return;
    }

    for (int32 ControllerId = CurrentPlayers.Num(); ControllerId < RequiredLocalPlayers; ++ControllerId)
    {
        FString OutError;
        ULocalPlayer* CreatedPlayer = CreateLocalPlayer(ControllerId, OutError, true);
        if (!CreatedPlayer)
        {
            UE_LOG(
                LogFishingSplitScreen,
                Error,
                TEXT("Failed to create LocalPlayer %d: %s"),
                ControllerId,
                *OutError
            );
        }
        else
        {
            UE_LOG(
                LogFishingSplitScreen,
                Log,
                TEXT("Created LocalPlayer %d for vertical split-screen."),
                ControllerId
            );
        }
    }
}

AFishingPlayerController* UFishingGameInstance::GetFishingPlayerController(int32 PlayerIndex) const
{
    if (PlayerIndex < 0 || PlayerIndex >= RequiredLocalPlayers)
    {
        return nullptr;
    }

    ULocalPlayer* LocalPlayer = GetLocalPlayerByIndex(PlayerIndex);
    if (!LocalPlayer)
    {
        return nullptr;
    }

    return Cast<AFishingPlayerController>(LocalPlayer->GetPlayerController(GetWorld()));
}

void UFishingGameInstance::HandlePixelStreamingUIInteraction(const FString& JsonDescriptor)
{
    TSharedPtr<FJsonObject> RootObj;
    const TSharedRef<TJsonReader<>> Reader = TJsonReaderFactory<>::Create(JsonDescriptor);
    if (!FJsonSerializer::Deserialize(Reader, RootObj) || !RootObj.IsValid())
    {
        return;
    }

    FString PacketType;
    if (!RootObj->TryGetStringField(TEXT("type"), PacketType) || PacketType != TEXT("gamepadInput"))
    {
        return;
    }

    int32 PlayerId = -1;
    if (!RootObj->TryGetNumberField(TEXT("playerId"), PlayerId))
    {
        return;
    }

    if (PlayerId != 0 && PlayerId != 1)
    {
        UE_LOG(LogFishingSplitScreen, Warning, TEXT("Rejected invalid gamepadInput playerId=%d"), PlayerId);
        return;
    }

    AFishingPlayerController* TargetController = GetFishingPlayerController(PlayerId);
    if (!TargetController)
    {
        return;
    }

    FFishingGamepadBridgeInput InputData;
    InputData.MoveX = static_cast<float>(RootObj->GetNumberField(TEXT("moveX")));
    InputData.MoveY = static_cast<float>(RootObj->GetNumberField(TEXT("moveY")));
    InputData.LookX = static_cast<float>(RootObj->GetNumberField(TEXT("lookX")));
    InputData.LookY = static_cast<float>(RootObj->GetNumberField(TEXT("lookY")));
    InputData.bCast = RootObj->GetBoolField(TEXT("cast"));
    InputData.bCancel = RootObj->GetBoolField(TEXT("cancel"));
    InputData.bHook = RootObj->GetBoolField(TEXT("hook"));
    InputData.bToggleCamera = RootObj->GetBoolField(TEXT("toggleCamera"));
    InputData.Reel = static_cast<float>(RootObj->GetNumberField(TEXT("reel")));
    InputData.Tension = static_cast<float>(RootObj->GetNumberField(TEXT("tension")));

    TargetController->ApplyGamepadBridgeInput(InputData);
}
