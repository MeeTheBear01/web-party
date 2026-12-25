#pragma once

#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "Fishing/FishingTypes.h"
#include "FishingComponent.generated.h"

DECLARE_DYNAMIC_MULTICAST_DELEGATE_TwoParams(FOnFishingStateChanged, EFishingState, OldState, EFishingState, NewState);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FOnFishCaughtSignature, const FCaughtFishRecord&, CaughtRecord);

/**
 * Per-player independent fishing state machine:
 * IDLE -> CASTING -> WAITING -> BITE -> FIGHTING -> CATCHING -> SUCCESS
 * Incorporates the white-scroll timing zone, 8 fish species, and 8s overhead catch display.
 */
UCLASS(ClassGroup=(Fishing), meta=(BlueprintSpawnableComponent))
class FISHINGSPLITSCREEN_API UFishingComponent : public UActorComponent
{
    GENERATED_BODY()

public:
    UFishingComponent();

    virtual void BeginPlay() override;
    virtual void TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction) override;

    UFUNCTION(BlueprintCallable, Category = "Fishing")
    void RequestCastOrStrike();

    UFUNCTION(BlueprintCallable, Category = "Fishing")
    void RequestCastWithStrength(float CastStrength);

    UFUNCTION(BlueprintCallable, Category = "Fishing")
    void RequestHook();

    UFUNCTION(BlueprintCallable, Category = "Fishing")
    void RequestCancel();

    UFUNCTION(BlueprintCallable, Category = "Fishing")
    void ApplyReelInput(float ReelAxis, float TensionAxis);

    UFUNCTION(BlueprintPure, Category = "Fishing")
    EFishingState GetState() const { return State; }

    UFUNCTION(BlueprintPure, Category = "Fishing")
    bool IsMovementLocked() const;

    UFUNCTION(BlueprintPure, Category = "Fishing|Fight")
    float GetTimingBarPos() const { return TimingBarPos; }

    UFUNCTION(BlueprintPure, Category = "Fishing|Fight")
    float GetTimingZoneCenter() const { return TimingZoneCenter; }

    UFUNCTION(BlueprintPure, Category = "Fishing|Fight")
    float GetTimingZoneWidth() const { return TimingZoneWidth; }

    UFUNCTION(BlueprintPure, Category = "Fishing|Fight")
    float GetFightProgress() const { return FightProgress; }

    UFUNCTION(BlueprintPure, Category = "Fishing")
    FCaughtFishRecord GetActiveFishRecord() const { return ActiveFish; }

    UFUNCTION(BlueprintPure, Category = "Fishing")
    bool IsRoundCompleted() const { return bRoundCompleted; }

    UFUNCTION(BlueprintPure, Category = "Fishing")
    FText GetLockedRewardLabel() const { return LockedRewardLabel; }

    UFUNCTION(BlueprintPure, Category = "Fishing")
    int32 GetPullsRemaining() const;

    UFUNCTION(BlueprintPure, Category = "Fishing|Fight")
    int32 GetPullActionCount() const { return PullActionCount; }

    UFUNCTION(BlueprintPure, Category = "Fishing|Fight")
    bool WasLastPullGood() const { return bLastPullGood; }

    UFUNCTION(BlueprintPure, Category = "Fishing")
    float GetCastDistance() const { return CastDistance; }

    UPROPERTY(BlueprintAssignable, Category = "Fishing|Events")
    FOnFishingStateChanged OnFishingStateChanged;

    UPROPERTY(BlueprintAssignable, Category = "Fishing|Events")
    FOnFishCaughtSignature OnFishCaught;

protected:
    UPROPERTY(EditDefaultsOnly, Category = "Fishing|Timing")
    float CastDuration = 0.55f;

    UPROPERTY(EditDefaultsOnly, Category = "Fishing|Timing")
    float BiteWindowDuration = 1.65f;

    UPROPERTY(EditDefaultsOnly, Category = "Fishing|Timing")
    float CatchingDuration = 0.75f;

    UPROPERTY(EditDefaultsOnly, Category = "Fishing|Timing")
    float CelebrateDuration = 8.0f;

    UPROPERTY(EditDefaultsOnly, Category = "Fishing|Fight")
    float FightStartProgress = 0.12f;

    UPROPERTY(EditDefaultsOnly, Category = "Fishing|Fight")
    float FightGoodPullGain = 0.18f;

    UPROPERTY(EditDefaultsOnly, Category = "Fishing|Fight")
    float FightBadPullTension = 0.22f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Fishing|Reward")
    bool bSingleRoundLockedMode = true;

    // Placeholder locked reward — replace with real prize table later
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Fishing|Reward")
    FText LockedRewardLabel = FText::FromString(TEXT("[LOCKED PRIZE PLACEHOLDER]"));

    bool bRoundCompleted = false;
    int32 PullActionCount = 0;
    bool bLastPullGood = true;

private:
    void SetState(EFishingState NewState);
    void PrepareNextFish();
    void ResetToIdle();
    void EvaluatePullAction();
    static float GetSpeciesWeightKg(EFishSpecies Species);
    static FText GetSpeciesDisplayName(EFishSpecies Species);

    EFishingState State = EFishingState::IDLE;
    float StateTimer = 0.0f;
    float WaitDuration = 2.5f;

    float TimingBarPos = 0.0f;
    float TimingBarDir = 1.0f;
    float TimingBarSpeed = 1.15f;
    float TimingZoneCenter = 0.5f;
    float TimingZoneWidth = 0.24f;
    float FightProgress = 0.0f;

    float PendingReelAxis = 0.0f;
    float PendingTensionAxis = 0.0f;
    bool bPrevReelActive = false;
    float CastDistance = 620.0f;

    FCaughtFishRecord ActiveFish;
};
