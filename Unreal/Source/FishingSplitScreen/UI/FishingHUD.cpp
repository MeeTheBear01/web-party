#include "UI/FishingHUD.h"
#include "Core/FishingPlayerState.h"
#include "Fishing/FishingComponent.h"
#include "Fishing/FishingInventoryComponent.h"
#include "Fishing/FishingLineComponent.h"
#include "Fishing/FishingRodComponent.h"
#include "Player/FishingCharacter.h"
#include "Player/FishingPlayerController.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"

void AFishingHUD::DrawHUD()
{
    Super::DrawHUD();

    if (!Canvas || !GEngine)
    {
        return;
    }

    const AFishingPlayerController* PC = Cast<AFishingPlayerController>(GetOwningPlayerController());
    const AFishingCharacter* Char = PC ? Cast<AFishingCharacter>(PC->GetPawn()) : nullptr;
    if (!PC || !Char)
    {
        return;
    }

    const int32 PlayerIdx = PC->GetLocalPlayerIndex();
    const FLinearColor AccentColor = (PlayerIdx == 0)
        ? FLinearColor(0.20f, 0.78f, 0.96f, 1.0f)
        : FLinearColor(0.32f, 0.90f, 0.56f, 1.0f);

    const float W = Canvas->SizeX;
    const float H = Canvas->SizeY;
    UFont* Font = GEngine->GetMediumFont();

    // Top-left player badge inside this player's viewport half
    DrawRect(FLinearColor(0.03f, 0.08f, 0.16f, 0.78f), 16.0f, 16.0f, 250.0f, 76.0f);
    const FString CameraStr = (Char->GetCameraMode() == EFishingCameraMode::FirstPerson) ? TEXT("1st Person") : TEXT("3rd Person");
    DrawText(
        FString::Printf(TEXT("PLAYER %d  [%s]"), PlayerIdx + 1, *CameraStr),
        AccentColor,
        28.0f,
        24.0f,
        Font,
        1.0f
    );

    if (const AFishingPlayerState* PS = PC->GetPlayerState<AFishingPlayerState>())
    {
        DrawText(
            FString::Printf(TEXT("Caught: %d  |  %.1f kg"), PS->CatchCount, PS->TotalWeightKg),
            FLinearColor::White,
            28.0f,
            50.0f,
            Font,
            0.95f
        );
    }

    const UFishingComponent* Fishing = Char->GetFishingComponent();
    if (!Fishing)
    {
        return;
    }

    const EFishingState State = Fishing->GetState();
    const FString StateLabel = GetStateLabel(static_cast<uint8>(State));

    // Status pill at top-right of this viewport half
    const float StatusW = 190.0f;
    DrawRect(FLinearColor(0.03f, 0.08f, 0.16f, 0.78f), W - StatusW - 16.0f, 16.0f, StatusW, 38.0f);
    DrawText(StateLabel, FLinearColor(0.98f, 0.82f, 0.28f, 1.0f), W - StatusW - 4.0f, 24.0f, Font, 1.0f);

    // Rod & Line status
    if (const UFishingLineComponent* Line = Char->GetLineComponent())
    {
        if (State == EFishingState::FIGHTING || State == EFishingState::WAITING || State == EFishingState::BITE)
        {
            const float BarW = FMath::Min(280.0f, W - 40.0f);
            const float BarX = (W - BarW) * 0.5f;
            const float TensionY = H - 108.0f;

            DrawRect(FLinearColor(0.04f, 0.07f, 0.14f, 0.85f), BarX - 8.0f, TensionY - 22.0f, BarW + 16.0f, 92.0f);
            DrawText(TEXT("LINE TENSION"), FLinearColor(0.85f, 0.92f, 1.0f, 1.0f), BarX, TensionY - 18.0f, Font, 0.85f);

            DrawRect(FLinearColor(0.15f, 0.20f, 0.28f, 1.0f), BarX, TensionY, BarW, 10.0f);
            const FLinearColor TensionColor = (Line->Tension > 0.75f)
                ? FLinearColor(0.95f, 0.25f, 0.25f, 1.0f)
                : FLinearColor(0.25f, 0.82f, 0.96f, 1.0f);
            DrawRect(TensionColor, BarX, TensionY, BarW * FMath::Clamp(Line->Tension, 0.0f, 1.0f), 10.0f);

            if (State == EFishingState::FIGHTING)
            {
                // White-scroll timing bar matching fish.ts gameplay
                const float TimingY = H - 72.0f;
                DrawRect(FLinearColor(0.12f, 0.16f, 0.24f, 1.0f), BarX, TimingY, BarW, 18.0f);

                const float ZoneCenter = Fishing->GetTimingZoneCenter();
                const float ZoneHalf = Fishing->GetTimingZoneWidth() * 0.5f;
                const float ZoneStart = FMath::Clamp(ZoneCenter - ZoneHalf, 0.0f, 1.0f);
                const float ZoneEnd = FMath::Clamp(ZoneCenter + ZoneHalf, 0.0f, 1.0f);
                DrawRect(
                    FLinearColor(0.18f, 0.82f, 0.44f, 0.90f),
                    BarX + BarW * ZoneStart,
                    TimingY,
                    BarW * (ZoneEnd - ZoneStart),
                    18.0f
                );

                // White scroll cursor
                const float CursorX = BarX + BarW * FMath::Clamp(Fishing->GetTimingBarPos(), 0.0f, 1.0f);
                DrawRect(FLinearColor::White, CursorX - 3.0f, TimingY - 3.0f, 6.0f, 24.0f);

                // Fight progress bar
                const float ProgY = H - 44.0f;
                DrawRect(FLinearColor(0.15f, 0.20f, 0.28f, 1.0f), BarX, ProgY, BarW, 10.0f);
                DrawRect(
                    FLinearColor(0.96f, 0.78f, 0.22f, 1.0f),
                    BarX,
                    ProgY,
                    BarW * FMath::Clamp(Fishing->GetFightProgress(), 0.0f, 1.0f),
                    10.0f
                );
            }
        }
    }

    // 8-second overhead catch banner inside this player's viewport
    if (State == EFishingState::SUCCESS)
    {
        const FCaughtFishRecord Fish = Fishing->GetActiveFishRecord();
        const float BannerW = FMath::Min(300.0f, W - 32.0f);
        const float BannerX = (W - BannerW) * 0.5f;
        const float BannerY = H * 0.22f;
        DrawRect(FLinearColor(0.04f, 0.14f, 0.22f, 0.90f), BannerX, BannerY, BannerW, 64.0f);
        DrawText(
            FString::Printf(TEXT("CAUGHT: %s (%.1f kg)"), *Fish.DisplayName.ToString(), Fish.WeightKg),
            FLinearColor(0.98f, 0.84f, 0.25f, 1.0f),
            BannerX + 16.0f,
            BannerY + 20.0f,
            Font,
            1.05f
        );
    }
}

FString AFishingHUD::GetStateLabel(uint8 StateValue)
{
    switch (static_cast<EFishingState>(StateValue))
    {
    case EFishingState::IDLE:     return TEXT("READY TO CAST (A)");
    case EFishingState::CASTING:  return TEXT("CASTING...");
    case EFishingState::WAITING:  return TEXT("WAITING FOR BITE...");
    case EFishingState::BITE:     return TEXT("BITE! PRESS A / X");
    case EFishingState::FIGHTING: return TEXT("REEL IN ZONE! (A/RT)");
    case EFishingState::CATCHING: return TEXT("LANDING FISH...");
    case EFishingState::SUCCESS:  return TEXT("NICE CATCH!");
    default:                      return TEXT("FISHING");
    }
}
