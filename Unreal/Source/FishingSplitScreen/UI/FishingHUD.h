#pragma once

#include "CoreMinimal.h"
#include "GameFramework/HUD.h"
#include "FishingHUD.generated.h"

/**
 * Per-player split-screen HUD rendered strictly inside each LocalPlayer's viewport half.
 * Draws player label, camera mode, fishing state, white-scroll timing bar,
 * line tension, catch notification (8s), and inventory summary.
 */
UCLASS()
class FISHINGSPLITSCREEN_API AFishingHUD : public AHUD
{
    GENERATED_BODY()

public:
    virtual void DrawHUD() override;

private:
    static FString GetStateLabel(uint8 StateValue);
};
